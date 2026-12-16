// Generates rule-heavy projects and compiles them (Maven for Paper/Spigot, Gradle for Fabric).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { buildContext, makeIdentity, staticChecks } from "../lib/project.js";
import { generateProject } from "../lib/engine/index.js";
import { mavenBuild } from "../lib/builder.js";

const DESC = `When a player breaks diamond ore, there is a 20% chance to strike lightning and give them 5 emeralds.
Add a /smite <player> command that strikes lightning on the target. Admins only.
Every 10 minutes give everyone a golden apple and broadcast "Free gapple!".
Disable fall damage.
When a player kills a zombie, spawn 2 more zombies.
Players can not break bedrock or place TNT.
When someone joins, give them speed 2 for 30 seconds and say "Welcome to the server!"
When a player right-clicks a blaze rod, launch them into the air with a 10 second cooldown.
/rtp command that randomly teleports you within 5000 blocks, 5 minute cooldown.
If a player sneaks while holding a feather they get levitation for 3 seconds.
Creepers don't destroy blocks.
When a player dies, show a title "You died!" and play a thunder sound.
Keep inventory on death.
No phantoms spawning.
When a player hits a player with a stick, knock them back and give them slowness 3 for 5 seconds.
Make a /day command that makes it day.
When a player eats a golden carrot they get night vision for 5 minutes.
Mining any ore gives triple drops at night.
/heal command that fully heals you and feeds you with a 60 second cooldown.
/giveme <amount> command that gives you diamonds.
When a player says "help" in chat, tell them "Use /spawn to get back!".
When a player respawns, give them resistance 2 for 10 seconds.
Summon a dragon pet that follows you around.`;

const G = "/home/claude/gradle-dist/gradle-9.9.4/bin/gradle";
const cases = process.argv.slice(2).length ? process.argv.slice(2) : ["paper:1.21.4", "spigot:1.21.4", "paper:1.20.4", "fabric:1.21.11"];
let failed = 0;
for (const c of cases) {
  const [platform, mc] = c.split(":");
  const ident = makeIdentity({ name: "Rule Test", author: "Shohman", version: "1.0.0" });
  const ctx = await buildContext({ platform, mc, ident, options: { language: "English", feedback: "actionbar", effects: true, guis: false, comments: "some", defaultPermission: "everyone", primaryColor: "green", accentColor: "gold" } });
  const out = generateProject(ctx, DESC);
  const files = [...ctx.buildFiles, ...out.files];
  const problems = staticChecks(ctx, files);
  console.log(`\n=== ${platform} ${mc}: ${out.features.length} features, ${out.rules} rules; static problems: ${problems.length ? problems.join(" | ") : "none"}`);
  if (c === cases[0]) console.log(out.plan);
  let ok;
  let log = "";
  if (platform === "fabric") {
    const dir = "/home/claude/fabric-rules";
    fs.rmSync(path.join(dir, "src"), { recursive: true, force: true });
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(dir, f.path)), { recursive: true });
      fs.writeFileSync(path.join(dir, f.path), f.encoding === "base64" ? Buffer.from(f.content, "base64") : f.content);
    }
    if (platform === "fabric" && c === cases[0]) console.log(out.plan);
    const r = spawnSync(G, ["build", "--no-daemon", "-q"], { cwd: dir, encoding: "utf8", timeout: 1500000 });
    ok = r.status === 0;
    log = (r.stdout + r.stderr).split("\n").filter((l) => !/JAVA_TOOL|_JAVA_OPTIONS/.test(l)).join("\n");
  } else {
    const r = await mavenBuild(files);
    ok = r.ok;
    log = r.log;
  }
  console.log(`build: ${ok ? "OK" : "FAILED"}`);
  if (!ok) { failed++; console.log(log.slice(0, 9000)); }
}
process.exit(failed ? 1 : 0);
