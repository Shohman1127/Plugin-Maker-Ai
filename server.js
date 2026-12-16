import express from "express";
import {
  PLATFORMS, makeIdentity, buildContext, parseOutput, mergeFiles, staticChecks, safePath,
} from "./lib/project.js";
import { callAI, aiConfigured, AI_INFO } from "./lib/ai.js";
import * as prompts from "./lib/prompts.js";
import { mavenBuild, hasMaven } from "./lib/builder.js";
import { initDb, dbEnabled } from "./lib/db.js";
import { authRouter, sameOrigin } from "./lib/auth.js";
import { projectsRouter } from "./lib/projects.js";
import { generateProject, ENGINE_FEATURES } from "./lib/engine/index.js";
import { VELOCITY_FEATURES } from "./lib/engine/velocity.js";

const PORT = process.env.PORT || 3000;
const REVIEW_PASS = process.env.REVIEW_PASS !== "false";
const BUILD_CHECK = process.env.BUILD_CHECK === "true";
const BUILD_ATTEMPTS = Math.max(1, Number(process.env.BUILD_ATTEMPTS || 3));

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});
app.use(express.json({ limit: "8mb" }));
app.use(express.static("public", { extensions: ["html"] }));
app.use("/api", sameOrigin);

try {
  if (await initDb()) console.log("Accounts enabled (database connected).");
  else console.log("Accounts disabled: DATABASE_URL is not set.");
} catch (e) {
  console.error("Database setup failed; accounts disabled:", e.message);
}

const needDb = (_req, res, next) =>
  dbEnabled() ? next() : res.status(503).json({ error: "Accounts aren't enabled on this server." });
app.use("/api/auth", needDb, authRouter);
app.use("/api/projects", needDb, projectsRouter);

let mavenReady = false;
if (BUILD_CHECK) {
  hasMaven().then((ok) => {
    mavenReady = ok;
    console.log(ok ? "Compile check enabled (Maven found)." : "BUILD_CHECK is on but Maven was not found.");
  });
}

// ---------- input validation ----------

class InputError extends Error {}

function str(v, max) {
  return String(v ?? "").trim().slice(0, max);
}

function pick(v, allowed, fallback) {
  return allowed.includes(v) ? v : fallback;
}

const COLORS = ["green", "dark_green", "aqua", "dark_aqua", "blue", "dark_blue", "light_purple", "dark_purple", "gold", "yellow", "red", "dark_red", "white", "gray", "dark_gray"];

function readOptions(o = {}) {
  const temperature = Number(o.temperature);
  return {
    complexity: pick(o.complexity, ["simple", "standard", "advanced"], "standard"),
    language: str(o.language, 30) || "English",
    prefix: str(o.prefix, 60),
    primaryColor: pick(o.primaryColor, COLORS, "green"),
    accentColor: pick(o.accentColor, COLORS, "gold"),
    feedback: pick(o.feedback, ["chat", "actionbar", "title", "bossbar"], "actionbar"),
    effects: o.effects !== false,
    config: o.config !== false,
    reloadCommand: o.reloadCommand !== false,
    guis: o.guis === true,
    persistence: pick(o.persistence, ["none", "yaml", "json"], "none"),
    defaultPermission: pick(o.defaultPermission, ["everyone", "op"], "everyone"),
    permissionPrefix: str(o.permissionPrefix, 40).toLowerCase().replace(/[^a-z0-9._-]/g, ""),
    comments: pick(o.comments, ["none", "some", "detailed"], "some"),
    debug: o.debug === true,
    bedrock: o.bedrock === true,
    environment: pick(o.environment, ["server", "both"], "server"),
    extra: str(o.extra, 2000),
    temperature: Number.isFinite(temperature) ? Math.min(1, Math.max(0, temperature)) : undefined,
    review: o.review !== false,
    compile: o.compile !== false,
  };
}

function readCommon(body) {
  const platform = String(body?.platform || "");
  if (!PLATFORMS[platform]) throw new InputError("Pick a platform: Paper, Spigot, Fabric or Velocity.");
  const mc = str(body?.mcVersion, 20);
  if (!/^\d+\.\d+(\.\d+)?$/.test(mc)) throw new InputError("The Minecraft version looks wrong (example: 1.21.11).");
  const ident = makeIdentity({
    name: str(body?.name, 40) || "My Plugin",
    author: str(body?.author, 40),
    version: str(body?.version, 20),
    description: str(body?.summary, 200),
  });
  return { platform, mc, ident, options: readOptions(body?.options) };
}

function readFiles(list) {
  if (!Array.isArray(list) || !list.length || list.length > 400) throw new InputError("The project files are missing or too many.");
  let total = 0;
  return list.map((f) => {
    const p = safePath(f?.path);
    if (!p || typeof f.content !== "string") throw new InputError("A project file is malformed.");
    total += f.content.length;
    if (total > 6_000_000) throw new InputError("The project is too large to edit.");
    return { path: p, content: f.content, ...(f.encoding === "base64" ? { encoding: "base64" } : {}), ...(f.executable ? { executable: true } : {}) };
  });
}

// ---------- streaming helpers ----------

function openStream(res) {
  const ac = new AbortController();
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();
  const ping = setInterval(() => res.write(": ping\n\n"), 15000);
  res.on("close", () => {
    clearInterval(ping);
    if (!res.writableFinished) ac.abort();
  });
  return {
    signal: ac.signal,
    send: (obj) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(obj)}\n\n`); },
    end: () => { clearInterval(ping); if (!res.writableEnded) res.end(); },
  };
}

function reporter(send, stage) {
  let chars = 0;
  let last = 0;
  return (delta) => {
    chars += delta.length;
    if (chars - last >= 250) {
      last = chars;
      send({ type: "progress", stage, chars });
    }
  };
}

const stage = (send, id, status, detail = "") => send({ type: "stage", id, status, detail });

// ---------- pipeline stages ----------

async function reviewStage(ctx, files, plan, send, signal, full) {
  const problems = staticChecks(ctx, files);
  if (!full && !problems.length) {
    stage(send, "review", "skipped", "No problems found by automatic checks");
    return files;
  }
  stage(send, "review", "active", problems.length ? `Fixing ${problems.length} detected problem(s) and reviewing` : "Checking every file for bugs");
  if (problems.length) send({ type: "log", text: `Automatic checks:\n${problems.map((p) => `- ${p}`).join("\n")}` });
  const out = await callAI(prompts.reviewMessages(ctx, files, plan, problems, full), {
    signal, onDelta: reporter(send, "review"), temperature: 0.1,
  });
  const parsed = parseOutput(out);
  if (parsed.noChanges || (!parsed.files.length && !parsed.deletes.length)) {
    stage(send, "review", "done", "No issues found");
    return files;
  }
  const merged = mergeFiles(files, parsed.files, parsed.deletes, ctx.locked);
  stage(send, "review", "done", `Improved ${parsed.files.length} file(s)`);
  return merged;
}

async function buildStage(ctx, files, send, signal) {
  const skip = (reason) => {
    stage(send, "build", "skipped", reason);
    return { files, result: { status: "skipped", reason } };
  };
  if (!ctx.options.compile) return skip("Compile check turned off");
  if (!BUILD_CHECK || !mavenReady) return skip("Compile check isn't enabled on this server");
  if (PLATFORMS[ctx.platform].build !== "maven") return skip("Fabric projects are built with Gradle on your machine");
  if (ctx.java > 21) return skip(`Needs Java ${ctx.java}; the build server has Java 21`);

  let current = files;
  let log = "";
  for (let attempt = 1; attempt <= BUILD_ATTEMPTS; attempt++) {
    stage(send, "build", "active", attempt === 1 ? "Compiling with Maven" : `Recompiling (attempt ${attempt})`);
    const r = await mavenBuild(current, { signal });
    log = r.log;
    send({ type: "log", text: `Build attempt ${attempt}:\n${r.log}` });
    if (r.ok) {
      stage(send, "build", "done", `Compiled on attempt ${attempt}`);
      return { files: current, result: { status: "passed", jarName: r.jarName, jar: r.jar, attempts: attempt } };
    }
    if (attempt === BUILD_ATTEMPTS || !aiConfigured()) break;
    stage(send, "build", "active", `Fixing compile errors (attempt ${attempt})`);
    const out = await callAI(prompts.fixMessages(ctx, current, r.log), {
      signal, onDelta: reporter(send, "build"), temperature: 0.1,
    });
    const parsed = parseOutput(out);
    current = mergeFiles(current, parsed.files, parsed.deletes, ctx.locked);
  }
  stage(send, "build", "failed", "Still has compile errors; see the build log");
  return { files: current, result: { status: "failed", log } };
}

async function generate(input, send, signal) {
  const ctx = await buildContext(input);
  const temperature = input.options.temperature;
  send({ type: "meta", versions: ctx.versions, identity: ctx.ident });

  stage(send, "plan", "active", "Designing features, commands and config");
  const plan = (await callAI(prompts.planMessages(ctx, input.description), {
    signal, onDelta: reporter(send, "plan"), temperature,
  })).trim();
  send({ type: "plan", text: plan });
  stage(send, "plan", "done", "Plan ready");

  stage(send, "write", "active", "Writing every file");
  let out = await callAI(prompts.generateMessages(ctx, input.description, plan), {
    signal, onDelta: reporter(send, "write"), temperature,
  });
  let parsed = parseOutput(out);
  if (!parsed.files.length) {
    stage(send, "write", "active", "Reformatting the output");
    out = await callAI(prompts.reformatMessages(ctx, input.description, plan, out), {
      signal, onDelta: reporter(send, "write"), temperature: 0.1,
    });
    parsed = parseOutput(out);
  }
  if (!parsed.files.length) throw new Error("The AI didn't return any files. Try again or simplify the request.");
  let files = mergeFiles(ctx.buildFiles, parsed.files, [], ctx.locked);
  stage(send, "write", "done", `${files.length} files written`);

  files = await reviewStage(ctx, files, plan, send, signal, REVIEW_PASS && input.options.review);
  const build = await buildStage(ctx, files, send, signal);

  send({
    type: "result",
    project: { files: build.files, notes: parsed.notes, plan, build: build.result, versions: ctx.versions, changed: [] },
  });
}

async function refine(input, send, signal) {
  const ctx = await buildContext(input);
  send({ type: "meta", versions: ctx.versions, identity: ctx.ident });
  stage(send, "plan", "skipped", "Using the existing plan");

  stage(send, "write", "active", "Applying your change");
  const base = mergeFiles(mergeFiles(input.files, [], [...ctx.locked]), ctx.buildFiles);
  const out = await callAI(prompts.refineMessages(ctx, base, input.instruction, input.plan), {
    signal, onDelta: reporter(send, "write"), temperature: input.options.temperature,
  });
  const parsed = parseOutput(out);
  if (!parsed.files.length && !parsed.deletes.length) throw new Error("The AI didn't return any changes. Try wording the change differently.");
  let files = mergeFiles(base, parsed.files, parsed.deletes, ctx.locked);
  const changed = parsed.files.map((f) => f.path).filter((p) => !ctx.locked.has(p));
  stage(send, "write", "done", `${changed.length} file(s) changed${parsed.deletes.length ? `, ${parsed.deletes.length} removed` : ""}`);

  files = await reviewStage(ctx, files, input.plan, send, signal, false);
  const build = await buildStage(ctx, files, send, signal);

  send({
    type: "result",
    project: { files: build.files, notes: parsed.notes, plan: input.plan, build: build.result, versions: ctx.versions, changed, deleted: parsed.deletes },
  });
}

// ---------- built-in engine (no AI) ----------

async function engineGenerate(input, send, signal) {
  const ctx = await buildContext(input);
  send({ type: "meta", versions: ctx.versions, identity: ctx.ident, engine: true });
  stage(send, "plan", "active", "Reading your description");
  const out = generateProject(ctx, input.engineText || input.description);
  send({ type: "plan", text: out.plan });
  const built = out.features.length + (out.rules || 0);
  stage(send, "plan", "done", `${built} part(s) understood${out.unknown.length ? `, ${out.unknown.length} couldn't be built` : ""}`);
  stage(send, "write", "active", "Writing the code");
  let files = mergeFiles(ctx.buildFiles, out.files, [], ctx.locked);
  stage(send, "write", "done", `${files.length} files assembled`);
  const problems = staticChecks(ctx, files);
  if (problems.length) {
    send({ type: "log", text: `Automatic checks:\n${problems.map((p) => `- ${p}`).join("\n")}` });
    stage(send, "review", "failed", `${problems.length} problem(s) found`);
  } else {
    stage(send, "review", "done", "Automatic checks passed");
  }
  const build = await buildStage(ctx, files, send, signal);
  return { ctx, out, build };
}

async function engineGenerateRoute(input, send, signal) {
  const { ctx, out, build } = await engineGenerate(input, send, signal);
  send({
    type: "result",
    project: { files: build.files, notes: out.notes, plan: out.plan, build: build.result, versions: ctx.versions, changed: [], engine: true, unknown: out.unknown },
  });
}

async function engineRefine(input, send, signal) {
  const history = (input.history || []).join("\n");
  input.engineText = [input.description, history, input.instruction].filter(Boolean).join("\n");
  const { ctx, out, build } = await engineGenerate(input, send, signal);
  const before = new Map(input.files.map((f) => [f.path, f.content]));
  const changed = build.files.filter((f) => before.get(f.path) !== f.content && !ctx.locked.has(f.path)).map((f) => f.path);
  const after = new Set(build.files.map((f) => f.path));
  const deleted = input.files.map((f) => f.path).filter((p) => !after.has(p));
  if (!changed.length && !deleted.length) {
    throw new Error("That change didn't alter anything the engine knows how to build. Try naming a feature or a number, e.g. \"make the heal cooldown 30 seconds\" or \"remove homes\".");
  }
  send({
    type: "result",
    project: { files: build.files, notes: out.notes, plan: out.plan, build: build.result, versions: ctx.versions, changed, deleted, engine: true, unknown: out.unknown },
  });
}

// ---------- routes ----------

function streamRoute(prepare, runner, engineRunner) {
  return async (req, res) => {
    let input;
    try {
      input = prepare(req.body);
    } catch (e) {
      return res.status(400).json({ error: e instanceof InputError ? e.message : "Bad request." });
    }
    const stream = openStream(res);
    try {
      await (aiConfigured() ? runner : engineRunner)(input, stream.send, stream.signal);
    } catch (e) {
      if (!stream.signal.aborted) {
        console.error("Pipeline failed:", e);
        stream.send({ type: "error", message: String(e.message || e).slice(0, 500) });
      }
    } finally {
      stream.end();
    }
  };
}

app.get("/healthz", (_req, res) => res.json({ ok: true }));

app.get("/api/config", (_req, res) => {
  res.json({
    aiConfigured: aiConfigured(),
    model: AI_INFO.model || null,
    reviewPass: REVIEW_PASS,
    buildCheck: BUILD_CHECK && mavenReady,
    accounts: dbEnabled(),
    engine: !aiConfigured(),
    engineFeatures: { bukkit: ENGINE_FEATURES, velocity: VELOCITY_FEATURES.map((f) => ({ id: f.id, title: f.title })) },
    platforms: Object.fromEntries(Object.entries(PLATFORMS).map(([k, v]) => [k, v.label])),
  });
});

app.post("/api/generate", streamRoute((body) => {
  const input = readCommon(body);
  input.description = str(body?.description, 6000);
  if (input.description.length < 15) throw new InputError("Describe what it should do in at least 15 characters.");
  return input;
}, generate, engineGenerateRoute));

app.post("/api/refine", streamRoute((body) => {
  const input = readCommon(body);
  input.instruction = str(body?.instruction, 4000);
  if (input.instruction.length < 3) throw new InputError("Describe the change you want.");
  input.files = readFiles(body?.files);
  input.plan = str(body?.plan, 20000);
  input.description = str(body?.description, 6000);
  input.history = Array.isArray(body?.history) ? body.history.map((h) => str(h, 4000)).slice(-50) : [];
  return input;
}, refine, engineRefine));

app.listen(PORT, () => {
  console.log(`Plugin Maker AI on http://localhost:${PORT} (${aiConfigured() ? `AI model ${AI_INFO.model}` : "built-in engine"})`);
});
