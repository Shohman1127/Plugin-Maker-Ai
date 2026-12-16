import { serializeFiles } from "./project.js";

const SYSTEM = `You are a senior Minecraft plugin and mod engineer who has shipped hundreds of production plugins and mods. You write clean, idiomatic, compile-ready Java that works the first time. You never leave TODOs, stubs or placeholders. You follow the requested output format exactly.
Never add hidden backdoors, remote code execution, or code that steals data from server owners or players.`;

const FULL_FORMAT = `OUTPUT FORMAT (strict)
For every file:
=== FILE: relative/path/from/project/root ===
<the complete file content, with no markdown code fences>
=== END FILE ===

After the files:
=== NOTES ===
<short markdown: what it does, commands with permissions, config options, how to build and install>
=== END NOTES ===

Output nothing before the first file and nothing after END NOTES.`;

const CHANGES_FORMAT = `OUTPUT FORMAT (strict)
Output ONLY the files you add or change, each one complete:
=== FILE: relative/path ===
<complete file content, no markdown fences>
=== END FILE ===
To delete a file, output a line: === DELETE: relative/path ===
Never output partial files, diffs or the server-managed build files.`;

const COMPLEXITY = {
  simple: "Keep the scope tight: implement exactly what was asked with clean code and minimal extras.",
  standard: "Implement what was asked thoroughly, with the small quality-of-life touches a good server owner expects.",
  advanced: "Go deep: implement what was asked plus thoughtful extras (admin tools, statistics, edge-case handling, extra configuration) that a premium marketplace plugin would ship with.",
};

const FEEDBACK = {
  chat: "chat messages",
  actionbar: "the action bar",
  title: "titles and subtitles",
  bossbar: "boss bars",
};

const COMMENTS = {
  none: "Do not add comments except where something is genuinely non-obvious.",
  some: "Add Javadoc to public classes and brief comments on non-obvious logic.",
  detailed: "Add thorough Javadoc to every class and public method and explain the logic, so a beginner can learn from the code.",
};

export function optionsBlock(ctx) {
  const o = ctx.options;
  const lines = [];
  lines.push(`- Scope: ${COMPLEXITY[o.complexity] || COMPLEXITY.standard}`);
  lines.push(`- Player-facing messages are written in ${o.language || "English"}.`);
  if (o.prefix) lines.push(`- Every chat message starts with this prefix (configurable): ${JSON.stringify(o.prefix)}`);
  lines.push(`- Color theme: primary ${o.primaryColor || "green"}, accent ${o.accentColor || "gold"}, errors red.`);
  lines.push(`- Show cooldowns, timers and status updates using ${FEEDBACK[o.feedback] || FEEDBACK.actionbar}.`);
  lines.push(o.effects === false ? "- Do not add sounds or particles." : "- Add fitting sounds and particles to make actions feel satisfying.");
  lines.push(o.config === false ? "- Do not create a config file; use constants." : "- Put all tunable values and messages in a config file with defaults.");
  if (o.config !== false && o.reloadCommand !== false) lines.push("- Include an admin reload subcommand that reloads the config without a restart.");
  if (o.guis) lines.push("- Add clickable inventory GUI menus where they make the feature easier to use (cancel item movement, handle clicks safely).");
  if (o.persistence === "yaml") lines.push("- Persist player data across restarts in a YAML data file, saved asynchronously-safe on change and on disable.");
  else if (o.persistence === "json") lines.push("- Persist player data across restarts in a JSON file using Gson, saved on change and on disable.");
  else lines.push("- No data needs to survive restarts unless the request requires it.");
  lines.push(`- Permission nodes start with "${o.permissionPrefix || ctx.ident.id}." and normal player permissions default to ${o.defaultPermission === "op" ? "op" : "true (everyone)"}; admin permissions default to op.`);
  lines.push(`- Comments: ${COMMENTS[o.comments] || COMMENTS.some}`);
  if (o.debug) lines.push("- Add a debug option in config that logs useful diagnostic messages to the console.");
  if (o.bedrock) lines.push("- Bedrock players join through Geyser: avoid anything that needs a client mod and keep GUIs and messages Bedrock-friendly.");
  if (ctx.platform === "fabric") {
    lines.push(o.environment === "both"
      ? "- This mod may include client-side code (put it under a ClientModInitializer \"client\" entrypoint)."
      : "- This mod is server-side only: environment \"server\" in fabric.mod.json, no client classes, works with vanilla clients.");
  }
  if (o.extra) lines.push(`- Extra instructions from the user: ${o.extra}`);
  return `USER OPTIONS\n${lines.join("\n")}`;
}

function platformGuide(ctx) {
  const { ident, java, mc, fabric } = ctx;
  const main = `${ident.pkg}.${ident.className}`;
  const apiVersion = mc.split(".").slice(0, 2).join(".");
  const pluginYml = `- src/main/resources/plugin.yml: name: ${ident.className}, version: '\${project.version}', main: ${main}, api-version: '${apiVersion}', author: ${ident.author}, description, then EVERY command (description, usage, permission, aliases if useful) and EVERY permission (description, default).
- Commands: implement CommandExecutor and TabCompleter, register both with getCommand("name") in onEnable. Every getCommand name must be declared in plugin.yml.
- Listeners: register with getServer().getPluginManager().registerEvents(...).
- Item data: PersistentDataContainer with new NamespacedKey(plugin, "key").
- Scheduling: Bukkit scheduler. Never touch worlds, entities or players from async threads.
- Config: src/main/resources/config.yml with defaults, saveDefaultConfig(), read through a small settings class.`;

  switch (ctx.platform) {
    case "paper":
      return `PAPER RULES
- Main class ${main} extends org.bukkit.plugin.java.JavaPlugin.
${pluginYml}
- Text: Adventure (net.kyori.adventure.text.Component, NamedTextColor, TextDecoration) and MiniMessage (net.kyori.adventure.text.minimessage.MiniMessage) for config messages. Paper bundles both. Never use deprecated ChatColor or legacy § strings, and never call deprecated String-based setDisplayName/setLore; use displayName(Component)/lore(List<Component>).`;
    case "spigot":
      return `SPIGOT RULES
- Main class ${main} extends org.bukkit.plugin.java.JavaPlugin.
${pluginYml}
- Text: org.bukkit.ChatColor and ChatColor.translateAlternateColorCodes('&', ...) for config messages. Adventure and MiniMessage are NOT available on Spigot. Use player.spigot().sendMessage(ChatMessageType.ACTION_BAR, ...) for action bars.`;
    case "velocity":
      return `VELOCITY RULES
- Main class ${main} annotated @com.velocitypowered.api.plugin.Plugin(id = "${ident.id}", name = "${ident.displayName}", version = "${ident.version}", authors = {"${ident.author}"}). No plugin.yml; the annotation processor generates velocity-plugin.json.
- Constructor annotated @com.google.inject.Inject taking ProxyServer, org.slf4j.Logger and @DataDirectory java.nio.file.Path. Set things up in a @Subscribe method for ProxyInitializeEvent.
- Commands: SimpleCommand (with suggest for tab completion) registered via server.getCommandManager().register(meta, command) using a CommandMeta built with metaBuilder.
- Text: Adventure and MiniMessage. Config: a file in the data directory, read with Gson or java.util.Properties (no other libraries).
- Scheduling: server.getScheduler().buildTask(this, ...).`;
    case "fabric":
      return `FABRIC RULES
- Mod id: ${ident.id}. Main entrypoint ${main} implements net.fabricmc.api.ModInitializer.
- Mappings: ${fabric.yarn ? `Yarn ${fabric.yarn} (e.g. ServerPlayerEntity, Text.literal, Identifier.of, ItemStack, World)` : "official Mojang names (e.g. ServerPlayer, Component.literal, ResourceLocation, Level)"}. Use names from these mappings only.
- src/main/resources/fabric.mod.json: schemaVersion 1, "id": "${ident.id}", "version": "\${version}" (literally, it is expanded at build), name, description, "authors": ["${ident.author}"], environment, entrypoints, "depends": {"fabricloader": ">=${fabric.loader}", "minecraft": "~${mc}", "java": ">=${java}", "fabric-api": "*"}.
- Prefer Fabric API events: CommandRegistrationCallback (Brigadier, CommandManager.literal/argument, permission checks via source.hasPermissionLevel or permission level 2 for admin), ServerTickEvents, ServerLifecycleEvents, ServerPlayConnectionEvents, ServerLivingEntityEvents, UseItemCallback, UseBlockCallback, AttackEntityCallback, PlayerBlockBreakEvents. Use Mixins only when no event exists; then add src/main/resources/${ident.id}.mixins.json (compatibilityLevel JAVA_${java}, package ${ident.pkg}.mixin) and list it under "mixins".
- Config: JSON in FabricLoader.getInstance().getConfigDir() via Gson, written with defaults on first start.
- Fabric API version: ${fabric.fabricApi || "latest for this Minecraft version"}. Only use modules and methods that exist in it.`;
    default:
      return "";
  }
}

function quality(ctx) {
  return `QUALITY BAR
- Every file is complete. No TODOs, no "...", no stubbed methods.
- Compiles on Java ${ctx.java} against ${ctx.apiDesc}. Every import is present and correct. Only APIs that exist in Minecraft ${ctx.mc}.
- Base package ${ctx.ident.pkg}; each file's package declaration matches its folder under src/main/java.
- Small focused classes: the main class wires things up; separate classes for commands, listeners, managers and config.
- Player state is keyed by UUID and cleaned up on quit; repeating tasks are cancelled on disable or shutdown.
- Every command has a permission, a clear usage message for bad input, and tab completion for its arguments.
- Never crash on bad input or offline players; check for null and validate arguments.
- If the request refers to a real series, server, game or character, use its real known names, items, abilities and numbers instead of inventing stand-ins.`;
}

function projectBlock(ctx) {
  const { ident } = ctx;
  return `PROJECT
- Type: ${ctx.label}
- Name: ${ident.displayName}
- Description: ${ident.description || "(write a fitting one)"}
- Author: ${ident.author}
- Version: ${ident.version}
- Minecraft: ${ctx.mc} (Java ${ctx.java})
- Base package: ${ident.pkg}
- Main class: ${ident.pkg}.${ident.className} (file ${ident.mainPath})

SERVER-MANAGED BUILD FILES (already provided; never output them):
${ctx.buildFiles.map((f) => `- ${f.path}`).join("\n")}
Only the platform API is available as a dependency. Do not use any other library.`;
}

const sys = { role: "system", content: SYSTEM };

export function planMessages(ctx, description) {
  return [sys, {
    role: "user",
    content: `Write a concise technical plan for this ${ctx.label} for Minecraft ${ctx.mc}.

REQUEST:
${description}

${optionsBlock(ctx)}

Include:
1. Summary (1-2 sentences)
2. Features, each with exact behavior and numbers (cooldowns, damage, durations, chances). Pick sensible defaults where the request is vague.
3. Commands: syntax, permission, tab completion
4. Permissions with defaults
5. Config keys with default values
6. Classes to create (fully qualified, under ${ctx.ident.pkg}) and the job of each
7. Edge cases to handle

Plain markdown, no code, under 600 words.`,
  }];
}

export function generateMessages(ctx, description, plan) {
  return [sys, {
    role: "user",
    content: `Build the complete ${ctx.label} described below.

${projectBlock(ctx)}

ORIGINAL REQUEST:
${description}

PLAN:
${plan}

${optionsBlock(ctx)}

${platformGuide(ctx)}

${quality(ctx)}

${FULL_FORMAT}`,
  }];
}

export function reformatMessages(ctx, description, plan, badOutput) {
  return [
    ...generateMessages(ctx, description, plan),
    { role: "assistant", content: badOutput.slice(0, 30000) },
    { role: "user", content: `That output did not use the required file format, so no files could be read. Output the complete project again using exactly this format.\n\n${FULL_FORMAT}` },
  ];
}

export function reviewMessages(ctx, files, plan, problems, full) {
  const detected = problems.length ? `AUTOMATED CHECKS FOUND THESE PROBLEMS (fix all of them):\n${problems.map((p) => `- ${p}`).join("\n")}\n` : "";
  const scope = full
    ? `Review it as a strict senior reviewer before it ships. Look for: compile errors (missing or wrong imports, wrong types, methods that don't exist in this API version), missing registrations (listeners, commands, entrypoints), wrong main class path, runtime errors (null pointers, async API access, concurrent modification), leaks (Player objects in maps, tasks never cancelled), plan features that are missing or stubbed, ignored user options, and weak player-facing polish.`
    : "Fix the problems listed below and nothing else.";
  return [sys, {
    role: "user",
    content: `You are reviewing a generated ${ctx.label} for Minecraft ${ctx.mc}. ${scope}

${projectBlock(ctx)}

${optionsBlock(ctx)}

${platformGuide(ctx)}

${detected}
PLAN:
${plan || "(none)"}

PROJECT FILES:
${serializeFiles(files)}

${CHANGES_FORMAT}
If nothing needs to change, output exactly: NO_CHANGES`,
  }];
}

export function fixMessages(ctx, files, log) {
  return [sys, {
    role: "user",
    content: `This ${ctx.label} for Minecraft ${ctx.mc} failed to compile. Fix every error so it compiles cleanly, without removing features.

COMPILER OUTPUT:
${log.slice(0, 12000)}

${projectBlock(ctx)}

${platformGuide(ctx)}

PROJECT FILES:
${serializeFiles(files)}

${CHANGES_FORMAT}`,
  }];
}

export function refineMessages(ctx, files, instruction, plan) {
  return [sys, {
    role: "user",
    content: `Apply this change request to the existing ${ctx.label} for Minecraft ${ctx.mc}:

CHANGE REQUEST:
${instruction}

Keep every existing feature working unless the request says otherwise. Update plugin.yml / fabric.mod.json, config defaults and permissions to match your changes.

${projectBlock(ctx)}

${optionsBlock(ctx)}

${platformGuide(ctx)}

${quality(ctx)}

ORIGINAL PLAN:
${plan || "(none)"}

CURRENT FILES:
${serializeFiles(files)}

${CHANGES_FORMAT}

After the files, add:
=== NOTES ===
<short markdown summary of what changed>
=== END NOTES ===`,
  }];
}
