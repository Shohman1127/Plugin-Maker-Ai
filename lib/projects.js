// Saved projects for signed-in users, with a version snapshot on every save.
import crypto from "node:crypto";
import express from "express";
import { q } from "./db.js";
import { requireUser } from "./auth.js";
import { safePath } from "./project.js";

const MAX_PROJECTS = 500;
const MAX_VERSIONS = 40;
const MAX_BYTES = 8_000_000;

class Bad extends Error {}

// Keeps only known fields and drops the compiled jar (too big to store).
function sanitize(p) {
  if (!p || typeof p !== "object") throw new Bad("Missing project.");
  if (!Array.isArray(p.files) || !p.files.length || p.files.length > 400) throw new Bad("The project has no files or too many.");
  const files = p.files.map((f) => {
    const path = safePath(f?.path);
    if (!path || typeof f.content !== "string") throw new Bad("A project file is malformed.");
    return { path, content: f.content, ...(f.encoding === "base64" ? { encoding: "base64" } : {}), ...(f.executable ? { executable: true } : {}) };
  });
  const r = p.request && typeof p.request === "object" ? p.request : {};
  const out = {
    request: {
      platform: String(r.platform || ""), mcVersion: String(r.mcVersion || ""), name: String(r.name || ""),
      author: String(r.author || ""), version: String(r.version || ""), summary: String(r.summary || ""),
      options: r.options && typeof r.options === "object" ? r.options : {},
    },
    description: String(p.description || ""),
    identity: p.identity && typeof p.identity === "object" ? p.identity : null,
    files,
    notes: String(p.notes || ""),
    plan: String(p.plan || ""),
    build: p.build && typeof p.build === "object" ? { ...p.build, jar: undefined } : null,
    versions: p.versions && typeof p.versions === "object" ? p.versions : {},
    changed: Array.isArray(p.changed) ? p.changed.map(String).slice(0, 400) : [],
    deleted: Array.isArray(p.deleted) ? p.deleted.map(String).slice(0, 400) : [],
    history: Array.isArray(p.history) ? p.history.map(String).slice(-100) : [],
    lastEdit: p.lastEdit && typeof p.lastEdit === "object" ? p.lastEdit : null,
    logs: Array.isArray(p.logs) ? p.logs.map((l) => String(l).slice(0, 20000)).slice(-10) : [],
    createdAt: Number(p.createdAt) || Date.now(),
  };
  const json = JSON.stringify(out);
  if (json.length > MAX_BYTES) throw new Bad("This project is too large to save.");
  return { data: out, json };
}

const titleOf = (d) => (d.identity?.displayName || d.request.name || "Untitled").slice(0, 80);

const listRow = (r) => ({
  id: r.id, title: r.title, platform: r.platform, mcVersion: r.mc_version,
  summary: r.summary, fileCount: r.file_count, createdAt: r.created_at, updatedAt: r.updated_at,
});

async function owned(userId, id) {
  const { rows } = await q("SELECT * FROM projects WHERE id = $1 AND user_id = $2", [id, userId]);
  return rows[0] || null;
}

async function addVersion(projectId, label, json) {
  await q("INSERT INTO project_versions (id, project_id, label, data) VALUES ($1, $2, $3, $4)", [
    crypto.randomUUID(), projectId, String(label || "Saved").slice(0, 200), json,
  ]);
  const { rows } = await q("SELECT id, created_at FROM project_versions WHERE project_id = $1", [projectId]);
  if (rows.length > MAX_VERSIONS) {
    const old = rows.sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).slice(0, rows.length - MAX_VERSIONS);
    for (const v of old) await q("DELETE FROM project_versions WHERE id = $1", [v.id]);
  }
}

async function versionsOf(projectId) {
  const { rows } = await q("SELECT id, label, created_at FROM project_versions WHERE project_id = $1", [projectId]);
  return rows
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map((v) => ({ id: v.id, label: v.label, createdAt: v.created_at }));
}

const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof Bad) res.status(400).json({ error: e.message });
    else next(e);
  }
};

export const projectsRouter = express.Router();
projectsRouter.use(requireUser);

projectsRouter.get("/", wrap(async (req, res) => {
  const { rows } = await q(
    "SELECT id, title, platform, mc_version, summary, file_count, created_at, updated_at FROM projects WHERE user_id = $1",
    [req._user.id]
  );
  rows.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  res.json({ projects: rows.map(listRow) });
}));

projectsRouter.post("/", wrap(async (req, res) => {
  const { data, json } = sanitize(req.body?.project);
  const count = await q("SELECT COUNT(*)::int AS n FROM projects WHERE user_id = $1", [req._user.id]);
  if (count.rows[0].n >= MAX_PROJECTS) throw new Bad(`You can keep up to ${MAX_PROJECTS} projects. Delete some first.`);
  const id = crypto.randomUUID();
  await q(
    `INSERT INTO projects (id, user_id, title, platform, mc_version, summary, file_count, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, req._user.id, titleOf(data), data.request.platform, data.request.mcVersion, data.description.slice(0, 300), data.files.length, json]
  );
  await addVersion(id, req.body?.label || "Generated", json);
  res.json({ id, versions: await versionsOf(id) });
}));

projectsRouter.get("/:id", wrap(async (req, res) => {
  const p = await owned(req._user.id, req.params.id);
  if (!p) return res.status(404).json({ error: "Project not found." });
  const data = typeof p.data === "string" ? JSON.parse(p.data) : p.data;
  res.json({ id: p.id, title: p.title, project: data, versions: await versionsOf(p.id) });
}));

projectsRouter.put("/:id", wrap(async (req, res) => {
  const p = await owned(req._user.id, req.params.id);
  if (!p) return res.status(404).json({ error: "Project not found." });
  const { data, json } = sanitize(req.body?.project);
  await q(
    `UPDATE projects SET data = $1, platform = $2, mc_version = $3, summary = $4, file_count = $5, updated_at = NOW() WHERE id = $6`,
    [json, data.request.platform, data.request.mcVersion, data.description.slice(0, 300), data.files.length, p.id]
  );
  await addVersion(p.id, req.body?.label || "Saved", json);
  res.json({ id: p.id, versions: await versionsOf(p.id) });
}));

projectsRouter.patch("/:id", wrap(async (req, res) => {
  const p = await owned(req._user.id, req.params.id);
  if (!p) return res.status(404).json({ error: "Project not found." });
  const title = String(req.body?.title ?? "").trim().slice(0, 80);
  if (!title) throw new Bad("Enter a name.");
  await q("UPDATE projects SET title = $1, updated_at = NOW() WHERE id = $2", [title, p.id]);
  res.json({ ok: true, title });
}));

projectsRouter.delete("/:id", wrap(async (req, res) => {
  const p = await owned(req._user.id, req.params.id);
  if (!p) return res.status(404).json({ error: "Project not found." });
  await q("DELETE FROM project_versions WHERE project_id = $1", [p.id]);
  await q("DELETE FROM projects WHERE id = $1", [p.id]);
  res.json({ ok: true });
}));

projectsRouter.get("/:id/versions/:vid", wrap(async (req, res) => {
  const p = await owned(req._user.id, req.params.id);
  if (!p) return res.status(404).json({ error: "Project not found." });
  const { rows } = await q("SELECT * FROM project_versions WHERE id = $1 AND project_id = $2", [req.params.vid, p.id]);
  if (!rows[0]) return res.status(404).json({ error: "Version not found." });
  const data = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
  res.json({ id: rows[0].id, label: rows[0].label, createdAt: rows[0].created_at, project: data });
}));
