// Plugin Maker's built-in generation engine. No language model: it recognises
// Minecraft features in the description and assembles tested Java modules.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FEATURES, CORE_MESSAGES, near } from "./catalog.js";
import { velocityProject, VELOCITY_FEATURES } from "./velocity.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = path.join(DIR, "templates", "bukkit");
const templateCache = new Map();

export class EngineError extends Error {}

function template(name) {
  if (!templateCache.has(name)) templateCache.set(name, fs.readFileSync(path.join(TEMPLATE_DIR, `${name}.java`), "utf8"));
  return templateCache.get(name);
}

const SYSTEM_FEATURES = new Set(["lifesteal", "economy", "combat", "bounties", "graves", "stats", "doubledrops", "kits", "homes", "warps", "tpa", "spawn", "back", "join", "announcer", "staffchat"]);
const STRONG_ITEMS = /custom (items?|weapons?)|abilit(y|ies)|right[- ]?click(s|ed)?(?! to (gain|redeem))|\b[A-Z][a-z]+ (Blade|Sword|Axe|Bow|Spear|Scythe|Staff|Wand|Hammer|Dagger|Katana)\b/;
const EXPLICIT = { heal: /\/heal\b|\/feed\b/i, fly: /\/fly\b/i };
const REMOVE = /^\s*(remove|delete|drop|disable|get rid of|no longer|without|don'?t (want|include|add)|no)\b/i;
const GENERIC = /^(?:(?:make|keep) (?:it|everything|all)|(?:add|include|with|use)|(?:all|every))?\b.{0,40}\b(config(urable|uration)?|permissions?|tab[- ]?complet\w*|messages?|sounds?|particles?|reload|polish(ed)?|clean code|thanks?|please|compatib\w+|optimi[sz]ed?|lag|performance)\b[^.]{0,30}[.!]?$/i;
const CONTINUES = /\d|\b(it|its|they|them|this|that|these|also|plus|then|and|but|players? (can|get|lose|gain)|max|min|cooldown|default)\b/i;

export function splitSentences(text) {
  return String(text)
    .replace(/\r/g, "")
    .split(/(?<=[.!?。！？])\s+|\n+|;\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

/** Works out which features a description asks for. */
export function detect(description, platform = "paper") {
  const catalog = platform === "velocity" ? VELOCITY_FEATURES : FEATURES;
  const sentences = splitSentences(description);
  const removed = new Set();
  const hits = new Map(); // feature id -> sentences
  const unknown = [];
  let previous = [];

  for (const sentence of sentences) {
    let matched = catalog.filter((f) => f.match.test(sentence)).map((f) => f.id);
    // A sentence with no keywords that continues the previous one ("Max 25 hearts.") belongs to it.
    if (!matched.length && previous.length && CONTINUES.test(sentence) && !REMOVE.test(sentence)
        && !/\b(summon|pet|boss|dragon|minigame|quest|npc|dungeon|custom (mob|block|dimension|biome))\b/i.test(sentence)) {
      matched = previous;
    }
    if (platform !== "velocity") {
      const hasSystem = matched.some((id) => SYSTEM_FEATURES.has(id));
      if (hasSystem) {
        matched = matched.filter((id) => id !== "items" && (!EXPLICIT[id] || EXPLICIT[id].test(sentence)));
      } else if (matched.includes("items") && (STRONG_ITEMS.test(sentence) || /\b(weapon|sword|blade|bow|axe|scythe|spear|staff|wand)s?\b/i.test(sentence))) {
        matched = matched.filter((id) => id === "items" || (EXPLICIT[id] && EXPLICIT[id].test(sentence)));
      }
    }
    if (REMOVE.test(sentence) && matched.length) {
      matched.forEach((id) => removed.add(id));
      continue;
    }
    if (!matched.length) {
      previous = [];
      if (sentence.split(/\s+/).length >= 3 && !GENERIC.test(sentence)) unknown.push(sentence);
      continue;
    }
    previous = matched;
    for (const id of matched) {
      if (!hits.has(id)) hits.set(id, []);
      hits.get(id).push(sentence);
    }
  }

  const features = catalog
    .filter((f) => hits.has(f.id) && !removed.has(f.id))
    .map((f) => {
      // Newest sentence first, so later instructions ("make the cooldown 10s") override earlier ones.
      const text = [...hits.get(f.id)].reverse().join(" ");
      const params = f.params(text, f.id === "items" ? hits.get(f.id).join(" ") : description);
      return { def: f, params, sentences: hits.get(f.id) };
    });
  return { features, unknown, removed: [...removed] };
}

// ---------- assembly ----------

const COLOR_CODES = { green: "&a", dark_green: "&2", aqua: "&b", dark_aqua: "&3", blue: "&9", dark_blue: "&1", light_purple: "&d", dark_purple: "&5", gold: "&6", yellow: "&e", red: "&c", dark_red: "&4", white: "&f", gray: "&7", dark_gray: "&8" };
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

function fill(code, vars) {
  let out = code;
  for (const [k, v] of Object.entries(vars)) out = out.split(k).join(v);
  return out;
}

function stripJavadoc(code) {
  return code.replace(/^[ \t]*\/\*\*[\s\S]*?\*\/[ \t]*\r?\n/gm, "");
}

function pluginYml(ctx, features, perm) {
  const { ident, options } = ctx;
  const playerDefault = options.defaultPermission === "op" ? "op" : "true";
  const apiVersion = ctx.mc.split(".").slice(0, 2).join(".");
  const lines = [
    `name: ${ident.className}`,
    `version: '\${project.version}'`,
    `main: ${ident.pkg}.${ident.className}`,
    `api-version: '${apiVersion}'`,
    `author: ${q(ident.author)}`,
    `description: ${q(ident.description || `${ident.displayName}: ${features.map((f) => f.def.title).join(", ")}`)}`,
    "commands:",
    `  ${ident.id}:`,
    `    description: ${q(`${ident.displayName} admin commands`)}`,
    `    usage: '/${ident.id} <reload|help>'`,
  ];
  const permissions = new Map();
  permissions.set(`${perm}.admin`, { desc: "Use admin commands", def: "op" });
  for (const f of features) {
    for (const c of f.def.commands) {
      lines.push(`  ${c.name}:`);
      lines.push(`    description: ${q(c.desc)}`);
      lines.push(`    usage: ${q(c.usage)}`);
      if (c.perm) lines.push(`    permission: ${perm}.${c.perm}`);
      if (c.aliases?.length) lines.push(`    aliases: [${c.aliases.join(", ")}]`);
    }
    for (const p of f.def.permissions) {
      permissions.set(`${perm}.${p.node}`, { desc: p.desc, def: p.level === "op" ? "op" : p.level === "none" ? "false" : playerDefault });
    }
  }
  if (features.some((f) => f.def.needsTeleport)) permissions.set(`${perm}.bypass.warmup`, { desc: "Teleport without a warmup", def: "op" });
  permissions.set(`${perm}.bypass.cooldown`, { desc: "Skip command cooldowns", def: "op" });
  lines.push("permissions:");
  lines.push(`  ${perm}.*:`);
  lines.push(`    description: Every ${ident.displayName} permission`);
  lines.push("    default: op");
  lines.push("    children:");
  for (const node of permissions.keys()) lines.push(`      ${node}: true`);
  for (const [node, p] of permissions) {
    lines.push(`  ${node}:`);
    lines.push(`    description: ${q(p.desc)}`);
    lines.push(`    default: ${p.def}`);
  }
  return lines.join("\n") + "\n";
}

function configYml(ctx, features, lang) {
  const { options, ident } = ctx;
  const li = lang === "ja" ? 1 : 0;
  const out = [
    `# ${ident.displayName} configuration`,
    "# Colors use & codes (&a green, &6 gold, &l bold...). {p} and {a} are the theme colors below.",
    "# Change anything, then run /" + ident.id + " reload.",
    "",
    `prefix: ${q(options.prefix ? `${options.prefix.trim()} ` : "")}`,
    "colors:",
    `  primary: ${q(COLOR_CODES[options.primaryColor] || "&a")}`,
    `  accent: ${q(COLOR_CODES[options.accentColor] || "&6")}`,
    "# How timers and cooldowns are shown: chat, actionbar, title or bossbar",
    `feedback: ${options.feedback || "actionbar"}`,
    `effects: ${options.effects !== false}`,
    `use-gui: ${options.guis === true}`,
    "",
  ];
  if (features.some((f) => f.def.needsTeleport)) {
    const warmup = features.map((f) => near(f.sentences.join(" "), /warm ?up|delay/)).find((d) => d != null && d <= 30);
    out.push("teleport:", `  warmup-seconds: ${warmup ?? 3}`, "  cancel-on-damage: true", "");
  }
  for (const f of features) {
    const section = f.def.config(f.params);
    if (section) out.push(`# ${f.def.title}`, section, "");
  }
  out.push("messages:");
  const messages = { ...CORE_MESSAGES };
  for (const f of features) Object.assign(messages, f.def.messages);
  for (const [key, pair] of Object.entries(messages)) out.push(`  ${key}: ${q(pair[li] ?? pair[0])}`);
  return out.join("\n") + "\n";
}

function planMarkdown(ctx, result, lang) {
  const { features, unknown, removed } = result;
  const lines = ["## What the engine built", ""];
  for (const f of features) lines.push(`- **${f.def.title}**: ${f.def.describe(f.params)}`);
  if (removed.length) lines.push("", `Removed on request: ${removed.join(", ")}.`);
  if (unknown.length) {
    lines.push("", "## Not built", "", "These parts of the request aren't in the built-in engine's feature library yet, so nothing was generated for them:", "");
    for (const s of unknown) lines.push(`- ${s}`);
  }
  lines.push("", "## Settings", "", `- Messages: ${lang === "ja" ? "Japanese" : "English"}${ctx.options.language && !/english|japanese/i.test(ctx.options.language) ? ` (${ctx.options.language} isn't available yet; messages are in English and can be translated in config.yml)` : ""}`,
    `- Timers shown on: ${ctx.options.feedback || "actionbar"}`, `- Menus (GUIs): ${ctx.options.guis ? "on" : "off"}`, `- Sounds & particles: ${ctx.options.effects !== false ? "on" : "off"}`);
  return lines.join("\n");
}

function notesMarkdown(ctx, features, perm) {
  const { ident } = ctx;
  const cmds = features.flatMap((f) => f.def.commands.map((c) => `- \`${c.usage}\`: ${c.desc}${c.perm ? ` (\`${perm}.${c.perm === "admin" ? "admin" : c.perm}\`)` : ""}`));
  const lines = [
    `# ${ident.displayName}`,
    "",
    `Generated by the Plugin Maker engine for ${ctx.label}, Minecraft ${ctx.mc}.`,
    "",
    "## Commands",
    "",
    `- \`/${ident.id} reload\`: reload config.yml (\`${perm}.admin\`)`,
    ...cmds,
  ];
  if (features.some((f) => f.def.id === "items")) {
    lines.push(`- \`/${ident.id} give <player> <item>\`: give a custom item (\`${perm}.admin\`)`, `- \`/${ident.id} items\`: list custom items`);
  }
  lines.push(
    "",
    "## Build and install",
    "",
    "1. Install Java " + ctx.java + " and Maven.",
    "2. Run `mvn package` in this folder.",
    `3. Copy \`target/${ident.className}-${ident.version}.jar\` into your server's \`plugins\` folder and restart.`,
    "",
    "## Customising",
    "",
    "Every number and every message is in `config.yml`. Change it and run `/" + ident.id + " reload`.",
  );
  if (features.some((f) => f.def.id === "items")) lines.push("Add new custom items by copying an entry under `items:`. Abilities: dash, blink, lightning, freeze, fire, heal, blast, poison, wither, launch, push, shield, speed, shadow. Triggers: right-click, hit, arrow-hit.");
  return lines.join("\n");
}

/**
 * Builds a project. Returns { files, plan, notes, features, unknown }.
 * ctx comes from lib/project.js buildContext.
 */
export function generateProject(ctx, description) {
  if (ctx.platform === "fabric") {
    throw new EngineError("The built-in engine builds Paper, Spigot and Velocity plugins. Fabric support is coming; pick Paper or Spigot for now.");
  }
  if (ctx.platform === "velocity") return velocityProject(ctx, description, { detect, splitSentences });

  const result = detect(description, ctx.platform);
  if (!result.features.length) {
    throw new EngineError(`I couldn't find any features I know how to build in that description. The engine can build: ${FEATURES.map((f) => f.title.toLowerCase()).join(", ")}. Describe one or more of those (for example "a /heal command with a 30 second cooldown").`);
  }
  const lang = /japanese|日本/i.test(ctx.options.language || "") ? "ja" : "en";
  const { ident } = ctx;
  const perm = ctx.options.permissionPrefix || ident.id;
  const dir = `src/main/java/${ident.pkg.replace(/\./g, "/")}`;
  const vars = {
    __PKG__: ident.pkg,
    __MAIN__: ident.className,
    __NAME__: ident.displayName,
    __PERM__: perm,
    __ADMIN__: ident.id,
    __COUNT__: String(result.features.length),
  };
  const finish = (code) => (ctx.options.comments === "none" ? stripJavadoc(code) : code);

  const files = [];
  const moduleLines = result.features.map((f) => `        new ${f.def.className}(this).enable();`).join("\n");
  files.push({ path: ident.mainPath, content: finish(fill(template("Main"), vars).replace("//__MODULES__", moduleLines)) });
  for (const core of ["Msg", "Util", "Cooldowns", "DataStore", "Gui", "AdminCommand", "Teleporter"]) {
    files.push({ path: `${dir}/${core}.java`, content: finish(fill(template(core), vars)) });
  }
  for (const f of result.features) {
    files.push({ path: `${dir}/${f.def.className}.java`, content: finish(fill(template(f.def.className), vars)) });
  }
  files.push({ path: "src/main/resources/plugin.yml", content: pluginYml(ctx, result.features, perm) });
  files.push({ path: "src/main/resources/config.yml", content: configYml(ctx, result.features, lang) });

  return {
    files,
    plan: planMarkdown(ctx, result, lang),
    notes: notesMarkdown(ctx, result.features, perm),
    features: result.features.map((f) => f.def.id),
    unknown: result.unknown,
  };
}

export const ENGINE_FEATURES = FEATURES.map((f) => ({ id: f.id, title: f.title }));
