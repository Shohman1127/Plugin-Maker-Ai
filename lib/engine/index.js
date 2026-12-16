// Plugin Maker's built-in generation engine. No language model: it recognises
// Minecraft features in the description and assembles tested Java modules.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FEATURES, CORE_MESSAGES, near } from "./catalog.js";
import { velocityProject, VELOCITY_FEATURES } from "./velocity.js";
import { parseRule, describeRule, extendRule } from "./rules.js";
import { bukkitRules } from "./rulesBukkit.js";
import { fabricRules, FABRIC_UNSUPPORTED_TRIGGERS } from "./rulesFabric.js";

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
const WEAK_FEATURES = new Set(["heal", "fly", "items", "join", "announcer", "doubledrops"]);
const FEATURE_COMMANDS = new Set(FEATURES.flatMap((f) => f.commands.map((c) => c.name)));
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
  const partial = [];
  const rules = [];
  let lastRule = null;
  let previous = [];

  for (const sentence of sentences) {
    // Quoted text is message content, not a feature request.
    const unquoted = sentence.replace(/["“][^"”]*["”]/g, " ");
    let matched = catalog.filter((f) => f.match.test(unquoted)).map((f) => f.id);
    if (platform !== "velocity" && !(REMOVE.test(sentence) && matched.length)) {
      const rule = parseRule(sentence);
      // "Admins only." / "It also gives them 5 diamonds." continues the rule before it.
      if (!rule && !matched.length && lastRule && extendRule(lastRule, sentence)) continue;
      if (rule && !rule.partial) {
        const ownedByFeature = platform !== "fabric" && rule.trigger.type === "command" && FEATURE_COMMANDS.has(rule.trigger.name);
        const namedItems = matched.includes("items") && (/\b[A-Z][a-zA-Z']+(?:\s+[A-Z][a-zA-Z']+){0,3}\s*\(/.test(sentence) || /custom (items?|weapons?|swords?)/i.test(sentence));
        const strongFeature = platform !== "fabric" && (namedItems || matched.some((id) => !WEAK_FEATURES.has(id)));
        if (!ownedByFeature && !strongFeature) {
          rules.push(rule);
          lastRule = rule;
          previous = [];
          continue;
        }
      }
      if (platform === "fabric") {
        previous = [];
        if (rule?.partial) partial.push(sentence);
        else if (sentence.split(/\s+/).length >= 3 && !GENERIC.test(sentence)) unknown.push(sentence);
        continue;
      }
      if (rule?.partial && !matched.length) {
        partial.push(sentence);
        previous = [];
        continue;
      }
    }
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
  // Split "can't break bedrock or place TNT" into two rules, then number them.
  const expanded = [];
  for (const r of rules) {
    expanded.push(r);
    if (r.trigger.also) {
      const { also, ...first } = r.trigger;
      expanded.push({ ...r, trigger: also });
      r.trigger = first;
    }
  }
  expanded.forEach((r, i) => { r.id = `r${i + 1}`; });
  return { features, unknown, partial, removed: [...removed], rules: expanded };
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

function pluginYml(ctx, features, perm, ruleCommands = []) {
  const { ident, options } = ctx;
  const playerDefault = options.defaultPermission === "op" ? "op" : "true";
  const apiVersion = ctx.mc.split(".").slice(0, 2).join(".");
  const lines = [
    `name: ${ident.className}`,
    `version: '\${project.version}'`,
    `main: ${ident.pkg}.${ident.className}`,
    `api-version: '${apiVersion}'`,
    `author: ${q(ident.author)}`,
    `description: ${q(ident.description || `${ident.displayName}${features.length ? `: ${features.map((f) => f.def.title).join(", ")}` : ""}`)}`,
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
  for (const c of ruleCommands) {
    lines.push(`  ${c.name}:`);
    lines.push(`    description: ${q(c.desc)}`);
    lines.push(`    usage: ${q(c.usage)}`);
    lines.push(`    permission: ${c.perm}`);
    if (c.permDefault) permissions.set(c.perm, { desc: `Use /${c.name}`, def: c.permDefault });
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

function configYml(ctx, features, lang, rulesSection = "") {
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
  if (rulesSection) out.push("# Custom rules: turn any rule off, or change its chance, cooldown and messages.", rulesSection, "");
  out.push("messages:");
  const messages = { ...CORE_MESSAGES };
  for (const f of features) Object.assign(messages, f.def.messages);
  for (const [key, pair] of Object.entries(messages)) out.push(`  ${key}: ${q(pair[li] ?? pair[0])}`);
  return out.join("\n") + "\n";
}

function planMarkdown(ctx, result, lang) {
  const { features, unknown, removed, rules = [], partial = [], unsupported = [] } = result;
  const lines = ["## What the engine built", ""];
  for (const f of features) lines.push(`- **${f.def.title}**: ${f.def.describe(f.params)}`);
  if (rules.length) {
    if (features.length) lines.push("");
    lines.push(...rules.map((r) => `- **Rule ${r.id.slice(1)}**: ${describeRule(r)}`));
  }
  if (removed.length) lines.push("", `Removed on request: ${removed.join(", ")}.`);
  if (partial.length) {
    lines.push("", "## Needs more detail", "", "I understood when these should happen but not what should happen. Add an action (give, heal, strike lightning, teleport, spawn, message…) and generate again:", "");
    for (const s of partial) lines.push(`- ${s}`);
  }
  if (unsupported.length) {
    lines.push("", "## Not available on this platform yet", "");
    for (const s of unsupported) lines.push(`- ${s}`);
  }
  if (unknown.length) {
    lines.push("", "## Not built", "", "The engine couldn't turn these into code. Try describing them as \"when <something happens>, <do something>\" or as \"/command that <does something>\":", "");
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
  if (ctx.platform === "velocity") return velocityProject(ctx, description, { detect, splitSentences });

  const result = detect(description, ctx.platform);
  const { ident } = ctx;
  const perm = ctx.options.permissionPrefix || ident.id;
  const dir = `src/main/java/${ident.pkg.replace(/\./g, "/")}`;

  if (ctx.platform === "fabric") {
    result.unsupported = [];
    result.rules = result.rules.filter((r) => {
      if (!FABRIC_UNSUPPORTED_TRIGGERS.has(r.trigger.type)) return true;
      result.unsupported.push(`${r.sentence} (this kind of event is supported on Paper/Spigot)`);
      return false;
    });
    result.rules.forEach((r, i) => { r.id = `r${i + 1}`; });
    if (!result.rules.length) throw new EngineError(nothingMessage(result));
    const out = fabricRules(ctx, result.rules);
    const notes = [
      `# ${ident.displayName}`, "", `Server-side Fabric mod for Minecraft ${ctx.mc}, generated by the Plugin Maker engine. Players don't need to install anything.`, "",
      "## Commands", "", `- \`/${ident.id} reload\`: reload config/${ident.id}.properties (ops)`,
      ...out.commands.map((c) => `- \`/${c}\``), "",
      "## Build", "", `1. Install Java ${ctx.java}.`, "2. Run `./gradlew build` (Windows: `gradlew.bat build`). The first build downloads Minecraft and takes a few minutes.",
      `3. Put \`build/libs/${ident.id}-${ident.version}.jar\` and Fabric API into the server's \`mods\` folder.`, "",
      "## Customising", "", `Every rule can be turned off and its chance, cooldown and messages changed in \`config/${ident.id}.properties\`.`,
    ].join("\n");
    return { files: out.files, plan: planMarkdown(ctx, result, "en"), notes, features: [], rules: result.rules.length, unknown: [...result.unknown, ...result.partial] };
  }

  if (!result.features.length && !result.rules.length) throw new EngineError(nothingMessage(result));
  const lang = /japanese|日本/i.test(ctx.options.language || "") ? "ja" : "en";
  const vars = {
    __PKG__: ident.pkg,
    __MAIN__: ident.className,
    __NAME__: ident.displayName,
    __PERM__: perm,
    __ADMIN__: ident.id,
    __COUNT__: String(result.features.length + result.rules.length),
  };
  const finish = (code) => (ctx.options.comments === "none" ? stripJavadoc(code) : code);

  const files = [];
  const moduleLines = [
    ...result.features.map((f) => `        new ${f.def.className}(this).enable();`),
    ...(result.rules.length ? ["        new CustomRules(this).enable();"] : []),
  ].join("\n");
  files.push({ path: ident.mainPath, content: finish(fill(template("Main"), vars).replace("//__MODULES__", moduleLines)) });
  for (const core of ["Msg", "Util", "Cooldowns", "DataStore", "Gui", "AdminCommand", "Teleporter"]) {
    files.push({ path: `${dir}/${core}.java`, content: finish(fill(template(core), vars)) });
  }
  for (const f of result.features) {
    files.push({ path: `${dir}/${f.def.className}.java`, content: finish(fill(template(f.def.className), vars)) });
  }
  let ruleOut = { config: "", commands: [] };
  if (result.rules.length) {
    ruleOut = bukkitRules(ctx, result.rules);
    files.push({ path: `${dir}/RuleActions.java`, content: finish(fill(template("RuleActions"), vars)) });
    files.push({ path: `${dir}/CustomRules.java`, content: finish(ruleOut.java) });
  }
  files.push({ path: "src/main/resources/plugin.yml", content: pluginYml(ctx, result.features, perm, ruleOut.commands) });
  files.push({ path: "src/main/resources/config.yml", content: configYml(ctx, result.features, lang, ruleOut.config) });

  let notes = notesMarkdown(ctx, result.features, perm);
  if (ruleOut.commands.length) {
    notes = notes.replace("## Build and install", `${ruleOut.commands.map((c) => `- \`${c.usage}\`: ${c.desc} (\`${c.perm}\`)`).join("\n")}\n\n## Build and install`);
  }
  if (result.rules.length) notes += "\n\nCustom rules are under `rules:` in config.yml. Each one can be turned off, and its chance, cooldown and messages changed.";

  return {
    files,
    plan: planMarkdown(ctx, result, lang),
    notes,
    features: result.features.map((f) => f.def.id),
    rules: result.rules.length,
    unknown: [...result.unknown, ...result.partial],
  };
}

function nothingMessage(result) {
  const parts = ["I couldn't turn that description into code."];
  if (result.partial.length) parts.push(`I understood when things should happen in "${result.partial[0]}" but not what should happen. Add an action, for example "give them 5 diamonds" or "strike lightning".`);
  parts.push('Describe what you want as "when <something happens>, <do something>" (for example "When a player breaks diamond ore, give them 5 emeralds") or as "/command that <does something>" (for example "/smite <player> strikes lightning on the target").');
  return parts.join(" ");
}

export const ENGINE_FEATURES = FEATURES.map((f) => ({ id: f.id, title: f.title }));
