// Generates projects with the built-in engine and compiles them with Maven.
import { buildContext, makeIdentity, staticChecks } from "../lib/project.js";
import { generateProject } from "../lib/engine/index.js";
import { mavenBuild } from "../lib/builder.js";

const opts = (o = {}) => ({ complexity: "standard", language: "English", primaryColor: "green", accentColor: "gold", feedback: "actionbar", effects: true, config: true, guis: true, comments: "some", defaultPermission: "everyone", ...o });

const EVERYTHING = `A /heal command with a 45 second cooldown and /feed. /fly for admins.
Players can /sethome, /home and /delhome with max 5 homes and a 3 second warmup. /spawn and /setspawn. /back after death with 20s cooldown.
/tpa requests that expire after 90 seconds. Server warps with /warp. Kits with a 1 day cooldown.
Lifesteal: killing a player steals a heart. Max 25 hearts, start with 10 hearts, banned for 2 hours when eliminated.
An economy with coins: start with 250 coins, 3 coins per mob kill, /pay and /baltop.
Combat tag for 20 seconds that blocks /spawn and /home.
Custom weapons: Frost Blade (right-click: freezes nearby enemies for 3s, 20s cooldown), Thunder Axe (lightning on the target every 5th hit), Void Bow (arrows teleport the shooter to where they land, 10s cooldown), Blaze Scythe (sets enemies on fire), Wind Spear (right-click dash forward 8 blocks, 8s cooldown).
30% chance of double ore drops. Welcome message on first join. Announce "&aVote for us!" every 10 minutes.
Track kills and kill streaks with a scoreboard. Bounties paid in emeralds. Death chests protected for 5 minutes. Staff chat.
Make it fly to the moon and summon a dragon pet.`;

const cases = [
  { platform: "paper", mc: "1.21.4", name: "Mega Core", desc: EVERYTHING, o: opts() },
  { platform: "spigot", mc: "1.21.4", name: "Spigot Core", desc: EVERYTHING, o: opts({ language: "Japanese", feedback: "bossbar", comments: "none" }) },
  { platform: "paper", mc: "1.20.4", name: "Old Paper", desc: EVERYTHING, o: opts({ guis: false }) },
  { platform: "paper", mc: "1.21.4", name: "Heal Plus", desc: "A /heal command with a 60 second cooldown.", o: opts() },
  { platform: "velocity", mc: "1.21.4", name: "Net Hub", desc: "/lobby and /hub send players to the server named hub. Staff chat across the network. Announce \"&eJoin our Discord!\" every 5 minutes.", o: opts() },
];

let failed = 0;
for (const c of cases) {
  const ident = makeIdentity({ name: c.name, author: "Shohman", version: "1.0.0" });
  const ctx = await buildContext({ platform: c.platform, mc: c.mc, ident, options: c.o });
  const t0 = Date.now();
  const out = generateProject(ctx, c.desc);
  const files = [...ctx.buildFiles, ...out.files];
  const problems = staticChecks(ctx, files);
  const r = await mavenBuild(files);
  console.log(`\n=== ${c.platform} ${c.mc} "${c.name}": ${out.features.join(", ")}`);
  console.log(`unknown: ${JSON.stringify(out.unknown)}`);
  console.log(`static problems: ${problems.length ? problems.join(" | ") : "none"}`);
  console.log(`build: ${r.ok ? "OK " + r.jarName : "FAILED"} (${Math.round((Date.now() - t0) / 1000)}s)`);
  if (!r.ok) { failed++; console.log(r.log.slice(0, 5000)); }
  if (c.name === "Mega Core") console.log(out.plan);
}
process.exit(failed ? 1 : 0);
