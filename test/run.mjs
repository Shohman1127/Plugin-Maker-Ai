// Drives /api/generate and /api/refine against a running server and prints a summary.
const BASE = process.env.BASE || "http://localhost:3997";

async function call(path, body) {
  const res = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!(res.headers.get("content-type") || "").includes("event-stream")) return { error: await res.json() };
  const text = await res.text();
  const events = text.split("\n\n").filter((c) => c.startsWith("data:")).map((c) => JSON.parse(c.slice(5)));
  return { events, result: events.find((e) => e.type === "result")?.project, error: events.find((e) => e.type === "error") };
}

const base = { platform: "paper", mcVersion: "1.21.4", name: "Heal Plus", author: "Shohman", options: { complexity: "advanced", guis: true, compile: true } };
const gen = await call("/api/generate", { ...base, description: "A /heal command with a 60 second cooldown and particles." });
if (gen.error) { console.log("GENERATE ERROR", gen.error); process.exit(1); }
console.log("stages:", gen.events.filter((e) => e.type === "stage").map((e) => `${e.id}:${e.status}${e.detail ? ` (${e.detail})` : ""}`).join(" | "));
console.log("logs:", gen.events.filter((e) => e.type === "log").map((e) => e.text).join("\n---\n"));
console.log("files:", gen.result.files.map((f) => f.path));
console.log("build:", gen.result.build.status, gen.result.build.reason || gen.result.build.jarName || "");
const main = gen.result.files.find((f) => f.path.endsWith("HealPlus.java"));
console.log("main has fences?", main.content.includes("```"));
console.log("heal cmd reviewed?", gen.result.files.find((f) => f.path.endsWith("HealCommand.java")).content.includes("setHealth"));

const ref = await call("/api/refine", { ...base, instruction: "Make the cooldown 30 seconds", files: gen.result.files, plan: gen.result.plan });
if (ref.error) { console.log("REFINE ERROR", ref.error); process.exit(1); }
console.log("refine changed:", ref.result.changed, "deleted:", ref.result.deleted);
console.log("pom untouched:", ref.result.files.find((f) => f.path === "pom.xml").content.includes("paper-api"));
console.log("old.yml gone:", !ref.result.files.some((f) => f.path.endsWith("old.yml")));

const bad = await call("/api/generate", { ...base, mcVersion: "abc", description: "x" });
console.log("validation:", bad.error);
