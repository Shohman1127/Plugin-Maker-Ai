// End-to-end test: engine generation + accounts + saved projects + versions.
const BASE = process.env.BASE || "http://localhost:3996";
let cookie = "";
let fails = 0;
const check = (ok, label) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) fails++; };

async function api(method, path, body, extra = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0].endsWith("=") ? "" : set.split(";")[0];
  const type = res.headers.get("content-type") || "";
  if (type.includes("event-stream")) {
    const events = (await res.text()).split("\n\n").filter((c) => c.startsWith("data:")).map((c) => JSON.parse(c.slice(5)));
    return { status: res.status, events };
  }
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

const cfg = await api("GET", "/api/config");
check(cfg.data.engine === true && cfg.data.accounts === true, "config reports engine + accounts");

const gen = await api("POST", "/api/generate", {
  platform: "paper", mcVersion: "1.21.4", name: "Heal Plus", author: "Shohman",
  description: "A /heal command with a 30 second cooldown. Players can /sethome with up to 4 homes. Summon a pet dragon.",
  options: { language: "Japanese" },
});
const result = gen.events.find((e) => e.type === "result")?.project;
check(!!result, "engine generated a project");
check(result.files.some((f) => f.path.endsWith("HealModule.java")) && result.files.some((f) => f.path.endsWith("HomesModule.java")), "heal + homes modules included");
check(result.unknown.length === 1 && /dragon/.test(result.unknown[0]), "unrecognised part reported");
check(result.files.find((f) => f.path.endsWith("config.yml")).content.includes("回復しました"), "Japanese messages");
check(gen.events.some((e) => e.type === "stage" && e.id === "review" && e.status === "done"), "automatic checks passed");

let r = await api("GET", "/api/projects");
check(r.status === 401, "projects need sign-in");
r = await api("POST", "/api/auth/signup", { email: "test@example.com", password: "short" });
check(r.status === 400, "short password rejected");
r = await api("POST", "/api/auth/signup", { email: "Test@Example.com", password: "correct horse", name: "Tester" });
check(r.status === 200 && r.data.user.email === "test@example.com" && !!cookie, "signup works and sets session");
r = await api("GET", "/api/auth/me");
check(r.data.user?.name === "Tester", "session recognised");

const project = { ...result, request: { platform: "paper", mcVersion: "1.21.4", name: "Heal Plus", author: "Shohman", version: "1.0.0", options: {} }, description: "heal", createdAt: Date.now(), build: { status: "passed", jar: "AAAA" } };
r = await api("POST", "/api/projects", { project, label: "Generated" });
check(r.status === 200 && r.data.versions.length === 1, "project saved with first version");
const id = r.data.id;

const ref = await api("POST", "/api/refine", {
  platform: "paper", mcVersion: "1.21.4", name: "Heal Plus", author: "Shohman", options: { language: "Japanese" },
  instruction: "Remove the homes. Make the heal cooldown 10 seconds.",
  description: "A /heal command with a 30 second cooldown. Players can /sethome with up to 4 homes.",
  history: [], files: result.files, plan: result.plan,
});
const refined = ref.events.find((e) => e.type === "result")?.project;
check(!!refined && refined.deleted.some((p) => p.endsWith("HomesModule.java")), "engine refine removed homes");
check(refined?.files.find((f) => f.path.endsWith("config.yml")).content.includes("heal-cooldown-seconds: 10"), "engine refine changed cooldown");

r = await api("PUT", `/api/projects/${id}`, { project: { ...project, files: refined.files }, label: "Change: remove homes" });
check(r.status === 200 && r.data.versions.length === 2, "update adds a version");
const firstVersion = r.data.versions.find((v) => v.label === "Generated");
r = await api("GET", `/api/projects/${id}/versions/${firstVersion.id}`);
check(r.data.project.files.some((f) => f.path.endsWith("HomesModule.java")), "old version still has homes");
check(r.data.project.build?.jar === undefined, "jar not stored");
r = await api("PATCH", `/api/projects/${id}`, { title: "Renamed" });
r = await api("GET", "/api/projects");
check(r.data.projects[0].title === "Renamed", "rename works");

r = await api("POST", "/api/projects", { project }, { Origin: "https://evil.example" });
check(r.status === 403, "cross-site write blocked");

const mine = cookie;
await api("POST", "/api/auth/logout");
r = await api("GET", "/api/auth/me");
check(r.data.user === null, "logout ends session");
r = await api("POST", "/api/auth/login", { email: "test@example.com", password: "wrong password" });
check(r.status === 401, "wrong password rejected");
r = await api("POST", "/api/auth/signup", { email: "other@example.com", password: "another pass", name: "Other" });
r = await api("GET", `/api/projects/${id}`);
check(r.status === 404, "other users can't read your project");
cookie = "";
r = await api("POST", "/api/auth/login", { email: "TEST@example.com", password: "correct horse" });
check(r.status === 200, "login works (case-insensitive email)");
r = await api("POST", "/api/auth/password", { current: "correct horse", next: "new password 1" });
check(r.status === 200, "password change");
r = await api("DELETE", `/api/projects/${id}`);
r = await api("GET", "/api/projects");
check(r.data.projects.length === 0, "delete works");
r = await api("POST", "/api/auth/delete", { password: "new password 1" });
check(r.status === 200, "account deletion");
void mine;
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
