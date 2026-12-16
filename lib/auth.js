// Email + password accounts with server-side sessions in an HttpOnly cookie.
import crypto from "node:crypto";
import { promisify } from "node:util";
import express from "express";
import { q } from "./db.js";

const scrypt = promisify(crypto.scrypt);
const COOKIE = "pm_session";
const SESSION_DAYS = 30;

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function verifyPassword(pw, stored) {
  const [kind, saltB64, hashB64] = String(stored).split("$");
  if (kind !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(pw, Buffer.from(saltB64, "base64"), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, actual);
}

function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setSessionCookie(req, res, token, maxAgeSec) {
  const secure = req.secure ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`);
}

async function startSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400 * 1000);
  await q("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [sha256(token), userId, expires]);
  setSessionCookie(req, res, token, SESSION_DAYS * 86400);
}

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, settings: u.settings || {}, createdAt: u.created_at });

export async function currentUser(req) {
  if (req._user !== undefined) return req._user;
  const token = parseCookies(req.headers.cookie)[COOKIE];
  req._user = null;
  if (token) {
    const { rows } = await q(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
      [sha256(token)]
    );
    if (rows[0]) {
      req._user = rows[0];
      req._token = token;
    }
  }
  return req._user;
}

export async function requireUser(req, res, next) {
  try {
    if (await currentUser(req)) return next();
    res.status(401).json({ error: "Sign in to do that." });
  } catch (e) {
    next(e);
  }
}

// Blocks cross-site requests that change data.
export function sameOrigin(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD") return next();
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) return res.status(403).json({ error: "Cross-site request blocked." });
    } catch {
      return res.status(403).json({ error: "Bad origin." });
    }
  }
  next();
}

// Brute-force protection for sign-in only (generation itself has no limits).
const attempts = new Map();
function tooManyAttempts(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < 15 * 60 * 1000);
  attempts.set(key, list);
  return list.length >= 10;
}
function recordAttempt(key) {
  attempts.get(key)?.push(Date.now()) ?? attempts.set(key, [Date.now()]);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v, max) => String(v ?? "").trim().slice(0, max);

function checkPassword(pw) {
  if (pw.length < 8) return "Use at least 8 characters for your password.";
  if (pw.length > 200) return "That password is too long.";
  return null;
}

export const authRouter = express.Router();

authRouter.get("/me", async (req, res, next) => {
  try {
    const u = await currentUser(req);
    res.json({ user: u ? publicUser(u) : null });
  } catch (e) { next(e); }
});

authRouter.post("/signup", async (req, res, next) => {
  try {
    const email = clean(req.body?.email, 254).toLowerCase();
    const password = String(req.body?.password ?? "");
    const name = clean(req.body?.name, 40) || email.split("@")[0];
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
    const pwError = checkPassword(password);
    if (pwError) return res.status(400).json({ error: pwError });
    const existing = await q("SELECT id FROM users WHERE email = $1", [email]);
    if (existing.rows.length) return res.status(409).json({ error: "An account with this email already exists. Sign in instead." });
    const id = crypto.randomUUID();
    await q("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, $4)", [id, email, name, await hashPassword(password)]);
    await startSession(req, res, id);
    const { rows } = await q("SELECT * FROM users WHERE id = $1", [id]);
    res.json({ user: publicUser(rows[0]) });
  } catch (e) { next(e); }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const email = clean(req.body?.email, 254).toLowerCase();
    const password = String(req.body?.password ?? "");
    const key = `${req.ip}|${email}`;
    if (tooManyAttempts(key)) return res.status(429).json({ error: "Too many sign-in attempts. Wait a few minutes and try again." });
    const { rows } = await q("SELECT * FROM users WHERE email = $1", [email]);
    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      recordAttempt(key);
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    await q("DELETE FROM sessions WHERE expires_at < NOW()");
    await startSession(req, res, user.id);
    res.json({ user: publicUser(user) });
  } catch (e) { next(e); }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (token) await q("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
    setSessionCookie(req, res, "", 0);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

authRouter.put("/settings", requireUser, async (req, res, next) => {
  try {
    const settings = req.body?.settings && typeof req.body.settings === "object" ? req.body.settings : {};
    const json = JSON.stringify(settings);
    if (json.length > 20000) return res.status(400).json({ error: "Settings are too large." });
    await q("UPDATE users SET settings = $1 WHERE id = $2", [json, req._user.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

authRouter.put("/profile", requireUser, async (req, res, next) => {
  try {
    const name = clean(req.body?.name, 40);
    if (!name) return res.status(400).json({ error: "Enter a name." });
    await q("UPDATE users SET name = $1 WHERE id = $2", [name, req._user.id]);
    res.json({ ok: true, name });
  } catch (e) { next(e); }
});

authRouter.post("/password", requireUser, async (req, res, next) => {
  try {
    const current = String(req.body?.current ?? "");
    const next_ = String(req.body?.next ?? "");
    if (!(await verifyPassword(current, req._user.password_hash))) return res.status(401).json({ error: "Your current password is incorrect." });
    const pwError = checkPassword(next_);
    if (pwError) return res.status(400).json({ error: pwError });
    await q("UPDATE users SET password_hash = $1 WHERE id = $2", [await hashPassword(next_), req._user.id]);
    await q("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [req._user.id, sha256(req._token)]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

authRouter.post("/delete", requireUser, async (req, res, next) => {
  try {
    if (!(await verifyPassword(String(req.body?.password ?? ""), req._user.password_hash))) {
      return res.status(401).json({ error: "Password is incorrect." });
    }
    const projects = await q("SELECT id FROM projects WHERE user_id = $1", [req._user.id]);
    for (const p of projects.rows) await q("DELETE FROM project_versions WHERE project_id = $1", [p.id]);
    await q("DELETE FROM projects WHERE user_id = $1", [req._user.id]);
    await q("DELETE FROM sessions WHERE user_id = $1", [req._user.id]);
    await q("DELETE FROM users WHERE id = $1", [req._user.id]);
    setSessionCookie(req, res, "", 0);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
