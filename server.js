import express from "express";

const PORT = process.env.PORT || 3000;
// Any OpenAI-compatible chat endpoint works: your own model server (vLLM, Ollama, LM Studio, llama.cpp server)
// or a hosted provider. Set these in the environment. The key never reaches the browser.
const AI_BASE_URL = (process.env.AI_BASE_URL || "http://localhost:11434/v1").replace(/\/$/, "");
const AI_API_KEY = process.env.AI_API_KEY || "";
const AI_MODEL = process.env.AI_MODEL || "your-model-name";
const MAX_PER_HOUR = Number(process.env.MAX_PER_HOUR || 10);

const app = express();
app.use(express.json({ limit: "100kb" }));
app.use(express.static("public"));

const PLATFORMS = {
  paper: "Paper plugin (Java, Bukkit/Paper API, Maven build with pom.xml, plugin.yml in src/main/resources)",
  fabric: "Fabric mod (Java, Fabric Loom with build.gradle, fabric.mod.json in src/main/resources)",
};

const SYSTEM = `You are an expert Minecraft plugin and mod developer. The user describes a plugin or mod and you generate a complete, buildable project.

Rules:
- Output ONLY a single JSON object, no prose and no markdown fences. Shape:
  {"files":[{"path":"relative/path/File.java","content":"..."}],"notes":"short build and install instructions"}
- Include every file needed to build: build file, main class, metadata file, and all source classes.
- Use the requested platform and Minecraft version. Use only APIs that exist in that version.
- Paths must be relative, must not contain "..", and must not start with "/".
- Keep the project focused and working. Prefer a small, correct feature set over a large broken one.
- Do not include malware, credential theft, or code that harms servers or players.`;

// Simple in-memory rate limit per IP.
const hits = new Map();
function allow(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= MAX_PER_HOUR) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

// Calls the site's own AI through an OpenAI-compatible chat completions endpoint.
async function callAI(userMessage) {
  const headers = { "Content-Type": "application/json" };
  if (AI_API_KEY) headers.Authorization = `Bearer ${AI_API_KEY}`;

  const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: AI_MODEL,
      temperature: 0.2,
      max_tokens: 16000,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: userMessage },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`AI server returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "";
}

function parseProject(text) {
  const cleaned = text.replace(/```(?:json)?/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON object in AI output");
  const data = JSON.parse(cleaned.slice(start, end + 1));
  if (!Array.isArray(data.files) || data.files.length === 0) {
    throw new Error("AI returned no files");
  }
  for (const f of data.files) {
    if (typeof f.path !== "string" || typeof f.content !== "string") {
      throw new Error("Malformed file entry");
    }
    if (f.path.includes("..") || f.path.startsWith("/")) {
      throw new Error(`Unsafe path rejected: ${f.path}`);
    }
  }
  return { files: data.files, notes: String(data.notes || "") };
}

app.post("/api/generate", async (req, res) => {
  if (!allow(req.ip)) {
    return res.status(429).json({ error: "Too many requests. Try again later." });
  }

  const platform = String(req.body?.platform || "");
  const mcVersion = String(req.body?.mcVersion || "").trim().slice(0, 20);
  const description = String(req.body?.description || "").trim();

  if (!PLATFORMS[platform]) {
    return res.status(400).json({ error: "Platform must be paper or fabric." });
  }
  if (!/^\d+\.\d+(\.\d+)?$/.test(mcVersion)) {
    return res.status(400).json({ error: "Minecraft version looks wrong (example: 1.21.4)." });
  }
  if (description.length < 20 || description.length > 4000) {
    return res.status(400).json({ error: "Describe the plugin in 20 to 4000 characters." });
  }

  const userMessage = `Platform: ${PLATFORMS[platform]}
Minecraft version: ${mcVersion}

Request:
${description}`;

  try {
    const text = await callAI(userMessage);
    res.json(parseProject(text));
  } catch (err) {
    console.error("Generation failed:", err.message);
    res.status(500).json({ error: "Generation failed. Try a simpler description." });
  }
});

app.listen(PORT, () => {
  console.log(`MC generator running on http://localhost:${PORT} (AI: ${AI_BASE_URL}, model: ${AI_MODEL})`);
});
