// Generates a server-side Fabric mod (Yarn mappings) from parsed rules.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeRule } from "./rules.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const J = (s) => JSON.stringify(String(s));
const prop = (s) => String(s).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/^\s/, "\\ ");

export const FABRIC_UNSUPPORTED_TRIGGERS = new Set(["consume", "fish", "levelup", "jump", "explode", "drop", "craft"]);

const PLAYER_ONLY = new Set(["give", "xp", "feed", "message", "title", "actionbar", "fly", "gamemode", "kick", "tpspawn", "tprandom"]);

function scoped(a, body) {
  const playerOnly = PLAYER_ONLY.has(a.type);
  if (a.scope === "all") return `for (ServerPlayerEntity each : world.getServer().getPlayerManager().getPlayerList()) { ${body("each")} }`;
  if (a.scope === "target") return playerOnly ? `if (t instanceof ServerPlayerEntity tp) { ${body("tp")} }` : `if (t != null) { ${body("t")} }`;
  if (a.scope === "here") return `if (here != null) { ${body(null)} }`;
  return `if (p != null) { ${body("p")} }`;
}
const pos = (w) => (w ? `${w}.getEntityPos()` : "here");

function actionCode(r, a, idx, msgs) {
  const id = r.id;
  const amount = (def) => (r.trigger.type === "command" && r.trigger.amountArg ? `num(what, ${def})` : String(def));
  const textKey = (kind, text) => { const k = `${kind}-${idx}`; msgs.push([k, text]); return `RulesConfig.text(${J(id)}, ${J(k)}, p, t)`; };
  switch (a.type) {
    case "message": { const tx = textKey("message", a.text); return scoped(a, (w) => `RuleActions.message(${w}, ${tx});`); }
    case "broadcast": { const tx = textKey("broadcast", a.text); return `RuleActions.broadcast(world.getServer(), ${tx});`; }
    case "title": { const tx = textKey("title", a.text); return scoped(a, (w) => `RuleActions.title(${w}, ${tx}, "");`); }
    case "actionbar": { const tx = textKey("actionbar", a.text); return scoped(a, (w) => `RuleActions.actionBar(${w}, ${tx});`); }
    case "give": return scoped(a, (w) => `RuleActions.give(${w}, ${J(a.material)}, ${amount(a.amount)});`);
    case "dropitem": return scoped(a, (w) => `RuleActions.drop(world, ${pos(w)}, ${J(a.material)}, ${amount(a.amount)});`);
    case "xp": return scoped(a, (w) => `RuleActions.xp(${w}, ${amount(a.amount)}, ${a.levels});`);
    case "heal": return scoped(a, (w) => `RuleActions.heal(${w}, ${a.hearts ?? 0});`);
    case "feed": return scoped(a, (w) => `RuleActions.feed(${w});`);
    case "damage": return scoped(a, (w) => `RuleActions.damage(${w}, ${amount(a.hearts)}, ${a.scope === "target" ? "p" : "null"});`);
    case "kill": return scoped(a, (w) => `RuleActions.kill(${w});`);
    case "effect": return scoped(a, (w) => `RuleActions.effect(${w}, ${J(a.effect)}, ${a.seconds}, ${a.level});`);
    case "cleareffects": return scoped(a, (w) => `RuleActions.clearEffects(${w});`);
    case "lightning": return scoped(a, (w) => `RuleActions.lightning(world, ${pos(w)}, ${a.harmless});`);
    case "explosion": return scoped(a, (w) => `RuleActions.explode(world, ${pos(w)}, ${a.power}f, ${a.breakBlocks}, p);`);
    case "fire": return scoped(a, (w) => (w ? `RuleActions.fire(${w}, ${a.seconds});` : ""));
    case "launch": return scoped(a, (w) => (w ? `RuleActions.launch(${w}, ${a.power.toFixed(2)});` : ""));
    case "dash": return scoped(a, (w) => (w ? `RuleActions.dash(${w}, ${a.power});` : ""));
    case "knockback": return scoped(a, (w) => (w ? `RuleActions.knockback(${w}, p != null ? p.getEntityPos() : ${w}.getEntityPos(), ${a.power});` : ""));
    case "tpspawn": return scoped(a, (w) => `RuleActions.toSpawn(${w});`);
    case "tprandom": return scoped(a, (w) => `RuleActions.randomTeleport(${w}, ${a.radius});`);
    case "tpup": return scoped(a, (w) => (w ? `RuleActions.up(${w}, ${a.blocks});` : ""));
    case "tptarget": return `if (p != null && t != null) p.requestTeleport(t.getX(), t.getY(), t.getZ());`;
    case "spawnmob": return scoped(a, (w) => `RuleActions.spawn(world, ${pos(w)}, ${J(a.entity)}, ${amount(a.amount)});`);
    case "sound": return scoped(a, (w) => `RuleActions.sound(world, ${pos(w)}, ${J(a.sound)});`);
    case "particles": return scoped(a, (w) => `RuleActions.particles(world, ${pos(w)}, ${J(a.particle)});`);
    case "fly": return scoped(a, (w) => `RuleActions.fly(${w}, ${a.toggle || r.trigger.type === "command"});`);
    case "gamemode": return scoped(a, (w) => `RuleActions.gamemode(${w}, ${J(a.mode)});`);
    case "kick": return scoped(a, (w) => `RuleActions.kick(${w}, ${J(a.text)});`);
    case "time": return `world.setTimeOfDay(${a.time}L);`;
    case "weather": return a.storm ? "world.setWeather(0, 6000, true, false);" : "world.setWeather(12000, 0, false, false);";
    case "extradrops":
      return r.trigger.type === "break" ? `if (p != null && pos != null && state != null) RuleActions.extraBlockDrops(world, pos, state, be, p, ${a.multiplier});` : "";
    case "console": return `RuleActions.console(world.getServer(), ${J(a.command)}.replace("{player}", p != null ? p.getName().getString() : "").replace("{target}", t != null ? t.getName().getString() : ""));`;
    case "cancel": return "";
    default: return `// unsupported action: ${a.type}`;
  }
}

function filterCode(r) {
  const t = r.trigger;
  switch (t.type) {
    case "join": return t.first ? `"first".equals(what)` : "true";
    case "kill": case "attack": case "useentity": return `RuleActions.entity(t, ${J(t.target)})`;
    case "spawn": return `RuleActions.entity(t, ${J(t.entity)})`;
    case "break": case "place": case "useblock": return `RuleActions.block(what, ${J(t.block)})`;
    case "use": return t.material === "#ANY" ? "true" : `what.equals(${J(t.material)})`;
    case "damage": return t.cause ? `cause(what, ${J(t.cause)})` : "true";
    case "chat": return `what.toLowerCase(java.util.Locale.ROOT).contains(${J(t.word)})`;
    default: return "true";
  }
}

function conditionCode(r) {
  const c = r.conditions;
  const parts = [];
  if (c.op && r.trigger.type !== "command") parts.push("(p != null && isOp(p))");
  if (c.holding) parts.push(`RuleActions.holding(p, ${J(c.holding)})`);
  if (c.sneaking) parts.push("(p != null && p.isSneaking())");
  if (c.healthBelow) parts.push(`(p != null && p.getHealth() < ${c.healthBelow * 2}f)`);
  if (c.world) parts.push(`RuleActions.world(p != null ? p : t, ${J(c.world)})`);
  if (c.time) parts.push(`${c.time === "night" ? "" : "!"}RuleActions.night(world)`);
  if (c.raining) parts.push("world.isRaining()");
  return parts.length ? parts.join(" && ") : "true";
}

function ruleMethod(r, msgs) {
  const body = r.actions.map((a, i) => actionCode(r, a, i + 1, msgs)).filter(Boolean).map((l) => "        " + l).join("\n");
  return `
    /** ${describeRule(r).replace(/\*\//g, "* /")} */
    private static boolean ${r.id}(ServerPlayerEntity p, LivingEntity t, ServerWorld world, Vec3d at, String what, BlockPos pos, BlockState state, BlockEntity be) {
        Vec3d here = at != null ? at : p != null ? p.getEntityPos() : t != null ? t.getEntityPos() : null;
        if (!(${filterCode(r)})) return false;
        if (!(${conditionCode(r)})) return false;
        if (!gate(${J(r.id)}, p)) return false;
${body}
        return true;
    }
`;
}

const cancels = (r) => r.actions.some((a) => a.type === "cancel");

function registerCode(rules, ident) {
  const by = (type) => rules.filter((r) => r.trigger.type === type);
  const lines = [];
  const call = (rs, args) => rs.map((r) => `${r.id}(${args});`).join(" ");

  if (by("join").length) lines.push(`        ServerPlayConnectionEvents.JOIN.register((handler, sender, server) -> {
            ServerPlayerEntity p = handler.player;
            String what = p.getStatHandler().getStat(Stats.CUSTOM, Stats.LEAVE_GAME) == 0 ? "first" : "";
            server.execute(() -> { ${call(by("join"), "p, null, (ServerWorld) p.getEntityWorld(), null, what, null, null, null")} });
        });`);
  if (by("quit").length) lines.push(`        ServerPlayConnectionEvents.DISCONNECT.register((handler, server) -> {
            ServerPlayerEntity p = handler.player;
            ${call(by("quit"), "p, null, (ServerWorld) p.getEntityWorld(), null, \"\", null, null, null")}
        });`);
  if (by("death").length || by("kill").length) lines.push(`        ServerLivingEntityEvents.AFTER_DEATH.register((entity, source) -> {
            ServerWorld world = (ServerWorld) entity.getEntityWorld();
            LivingEntity attacker = source.getAttacker() instanceof LivingEntity le ? le : null;
            if (entity instanceof ServerPlayerEntity victim) { ${call(by("death"), "victim, attacker, world, victim.getEntityPos(), \"\", null, null, null")} }
            if (source.getAttacker() instanceof ServerPlayerEntity killer && killer != entity) { ${call(by("kill"), "killer, entity, world, entity.getEntityPos(), RuleActions.entityName(entity), null, null, null")} }
        });`);
  if (by("keepinv").length) lines.push(`        ServerLivingEntityEvents.ALLOW_DEATH.register((entity, source, amount) -> {
            if (entity instanceof ServerPlayerEntity p && (${by("keepinv").map((r) => `${r.id}(p, null, (ServerWorld) p.getEntityWorld(), null, "", null, null, null)`).join(" || ")})) {
                List<ItemStack> items = new ArrayList<>();
                for (int i = 0; i < p.getInventory().size(); i++) items.add(p.getInventory().getStack(i).copy());
                kept.put(p.getUuid(), items);
                keptLevels.put(p.getUuid(), p.experienceLevel);
                p.getInventory().clear();
                p.experienceLevel = 0;
                p.experienceProgress = 0;
                p.totalExperience = 0;
            }
            return true;
        });
        ServerPlayerEvents.COPY_FROM.register((oldPlayer, newPlayer, alive) -> {
            List<ItemStack> items = kept.remove(oldPlayer.getUuid());
            if (items != null) for (int i = 0; i < items.size() && i < newPlayer.getInventory().size(); i++) newPlayer.getInventory().setStack(i, items.get(i));
            Integer level = keptLevels.remove(oldPlayer.getUuid());
            if (level != null) newPlayer.experienceLevel = level;
        });`);
  if (by("respawn").length) lines.push(`        ServerPlayerEvents.AFTER_RESPAWN.register((oldPlayer, p, alive) -> {
            ${call(by("respawn"), "p, null, (ServerWorld) p.getEntityWorld(), null, \"\", null, null, null")}
        });`);
  if (by("break").length) lines.push(`        PlayerBlockBreakEvents.BEFORE.register((w, player, pos, state, be) -> {
            if (!(player instanceof ServerPlayerEntity p) || !(w instanceof ServerWorld world)) return true;
            String what = RuleActions.blockName(state);
            Vec3d at = Vec3d.ofCenter(pos);
            boolean allow = true;
            ${by("break").map((r) => (cancels(r) ? `if (${r.id}(p, null, world, at, what, pos, state, be)) allow = false;` : `${r.id}(p, null, world, at, what, pos, state, be);`)).join("\n            ")}
            return allow;
        });`);
  if (by("place").length || by("useblock").length) lines.push(`        UseBlockCallback.EVENT.register((player, w, hand, hit) -> {
            if (hand != Hand.MAIN_HAND || !(player instanceof ServerPlayerEntity p) || !(w instanceof ServerWorld world)) return ActionResult.PASS;
            boolean deny = false;
            BlockPos clicked = hit.getBlockPos();
            ${by("useblock").map((r) => (cancels(r) ? `if (${r.id}(p, null, world, Vec3d.ofCenter(clicked), RuleActions.blockName(world.getBlockState(clicked)), clicked, null, null)) deny = true;` : `${r.id}(p, null, world, Vec3d.ofCenter(clicked), RuleActions.blockName(world.getBlockState(clicked)), clicked, null, null);`)).join("\n            ")}
            if (p.getStackInHand(hand).getItem() instanceof BlockItem blockItem) {
                String what = RuleActions.blockName(blockItem.getBlock().getDefaultState());
                BlockPos target = clicked.offset(hit.getSide());
                ${by("place").map((r) => (cancels(r) ? `if (${r.id}(p, null, world, Vec3d.ofCenter(target), what, target, null, null)) deny = true;` : `${r.id}(p, null, world, Vec3d.ofCenter(target), what, target, null, null);`)).join("\n                ")}
            }
            return deny ? ActionResult.FAIL : ActionResult.PASS;
        });`);
  if (by("use").length) lines.push(`        UseItemCallback.EVENT.register((player, w, hand) -> {
            if (hand != Hand.MAIN_HAND || !(player instanceof ServerPlayerEntity p) || !(w instanceof ServerWorld world)) return ActionResult.PASS;
            String what = RuleActions.itemName(p.getStackInHand(hand));
            boolean deny = false;
            ${by("use").map((r) => (cancels(r) ? `if (${r.id}(p, null, world, null, what, null, null, null)) deny = true;` : `${r.id}(p, null, world, null, what, null, null, null);`)).join("\n            ")}
            return deny ? ActionResult.FAIL : ActionResult.PASS;
        });`);
  if (by("useentity").length) lines.push(`        UseEntityCallback.EVENT.register((player, w, hand, entity, hit) -> {
            if (hand != Hand.MAIN_HAND || !(player instanceof ServerPlayerEntity p) || !(w instanceof ServerWorld world) || !(entity instanceof LivingEntity t)) return ActionResult.PASS;
            boolean deny = false;
            ${by("useentity").map((r) => (cancels(r) ? `if (${r.id}(p, t, world, t.getEntityPos(), RuleActions.entityName(t), null, null, null)) deny = true;` : `${r.id}(p, t, world, t.getEntityPos(), RuleActions.entityName(t), null, null, null);`)).join("\n            ")}
            return deny ? ActionResult.FAIL : ActionResult.PASS;
        });`);
  if (by("attack").length) lines.push(`        AttackEntityCallback.EVENT.register((player, w, hand, entity, hit) -> {
            if (!(player instanceof ServerPlayerEntity p) || !(w instanceof ServerWorld world) || !(entity instanceof LivingEntity t)) return ActionResult.PASS;
            boolean deny = false;
            ${by("attack").map((r) => (cancels(r) ? `if (${r.id}(p, t, world, t.getEntityPos(), RuleActions.entityName(t), null, null, null)) deny = true;` : `${r.id}(p, t, world, t.getEntityPos(), RuleActions.entityName(t), null, null, null);`)).join("\n            ")}
            return deny ? ActionResult.FAIL : ActionResult.PASS;
        });`);
  if (by("damage").length) lines.push(`        ServerLivingEntityEvents.ALLOW_DAMAGE.register((entity, source, amount) -> {
            if (!(entity instanceof ServerPlayerEntity p)) return true;
            String what = source.getName();
            ServerWorld world = (ServerWorld) p.getEntityWorld();
            boolean allow = true;
            ${by("damage").map((r) => (cancels(r) ? `if (${r.id}(p, null, world, null, what, null, null, null)) allow = false;` : `${r.id}(p, null, world, null, what, null, null, null);`)).join("\n            ")}
            return allow;
        });`);
  if (by("chat").length) lines.push(`        ServerMessageEvents.CHAT_MESSAGE.register((message, p, params) -> {
            String what = message.getContent().getString();
            ServerWorld world = (ServerWorld) p.getEntityWorld();
            world.getServer().execute(() -> { ${call(by("chat"), "p, null, world, null, what, null, null, null")} });
        });`);
  if (by("sleep").length) lines.push(`        EntitySleepEvents.START_SLEEPING.register((entity, sleepPos) -> {
            if (entity instanceof ServerPlayerEntity p) { ${call(by("sleep"), "p, null, (ServerWorld) p.getEntityWorld(), Vec3d.ofCenter(sleepPos), \"\", sleepPos, null, null")} }
        });`);
  if (by("spawn").length) lines.push(`        ServerEntityEvents.ENTITY_LOAD.register((entity, world) -> {
            if (entity instanceof PlayerEntity || !(entity instanceof LivingEntity t)) return;
            if (${by("spawn").map((r) => `${r.id}(null, t, world, t.getEntityPos(), RuleActions.entityName(t), null, null, null)`).join(" || ")}) entity.discard();
        });`);

  const timers = by("timer");
  const sneaks = by("sneak");
  const hunger = by("hunger");
  if (timers.length || sneaks.length || hunger.length) {
    lines.push(`        ServerTickEvents.END_SERVER_TICK.register(server -> {
            tick++;
            ServerWorld overworld = server.getOverworld();
${timers.map((r) => {
    const perPlayer = r.actions.some((a) => a.scope === "subject") && r.actions.every((a) => a.scope !== "all");
    return `            if (tick % (Math.max(1, RulesConfig.getInt("rules.${r.id}.every-seconds", ${r.trigger.seconds})) * 20L) == 0 && !server.getPlayerManager().getPlayerList().isEmpty()) {
                ${perPlayer ? `for (ServerPlayerEntity each : server.getPlayerManager().getPlayerList()) ${r.id}(each, null, (ServerWorld) each.getEntityWorld(), null, "", null, null, null);` : `${r.id}(null, null, overworld, Vec3d.ofCenter(overworld.getSpawnPoint().getPos()), "", null, null, null);`}
            }`;
  }).join("\n")}
            for (ServerPlayerEntity p : server.getPlayerManager().getPlayerList()) {
${sneaks.length ? `                boolean nowSneaking = p.isSneaking();
                Boolean before = sneaking.put(p.getUuid(), nowSneaking);
                if (nowSneaking && (before == null || !before)) { ${call(sneaks, "p, null, (ServerWorld) p.getEntityWorld(), null, \"\", null, null, null")} }` : ""}
${hunger.length ? `                if (tick % 20 == 0 && (${hunger.map((r) => `${r.id}(p, null, (ServerWorld) p.getEntityWorld(), null, "", null, null, null)`).join(" || ")})) RuleActions.feed(p);` : ""}
            }
        });`);
  }
  return lines.join("\n");
}

function commandCode(rules, ident) {
  const cmds = new Map();
  for (const r of rules.filter((x) => x.trigger.type === "command")) {
    if (!cmds.has(r.trigger.name)) cmds.set(r.trigger.name, []);
    cmds.get(r.trigger.name).push(r);
  }
  const regs = [];
  const methods = [];
  for (const [name, rs] of cmds) {
    const admin = rs.some((r) => r.conditions.op);
    const target = rs.some((r) => r.trigger.targetArg);
    const amount = rs.some((r) => r.trigger.amountArg);
    const m = `cmd_${name.replace(/[^a-z0-9]/g, "_")}`;
    const req = admin ? "\n                .requires(source -> isOp(source))" : "";
    let chain;
    if (target) {
      const amountPart = amount ? `
                    .then(CommandManager.argument("amount", IntegerArgumentType.integer(1))
                        .executes(c -> ${m}(c.getSource(), EntityArgumentType.getPlayer(c, "target"), String.valueOf(IntegerArgumentType.getInteger(c, "amount")))))` : "";
      chain = `
                .then(CommandManager.argument("target", EntityArgumentType.player())
                    .executes(c -> ${m}(c.getSource(), EntityArgumentType.getPlayer(c, "target"), ""))${amountPart})`;
    } else if (amount) {
      chain = `
                .executes(c -> ${m}(c.getSource(), null, ""))
                .then(CommandManager.argument("amount", IntegerArgumentType.integer(1))
                    .executes(c -> ${m}(c.getSource(), null, String.valueOf(IntegerArgumentType.getInteger(c, "amount")))))`;
    } else {
      chain = `
                .executes(c -> ${m}(c.getSource(), null, ""))`;
    }
    regs.push(`            dispatcher.register(CommandManager.literal(${J(name)})${req}${chain});`);
    const selfNeeded = rs.some((r) => r.actions.some((a) => a.scope === "subject"));
    const feedback = rs.some((r) => r.actions.some((a) => ["message", "broadcast", "title", "actionbar"].includes(a.type)));
    methods.push(`
    private static int ${m}(ServerCommandSource source, ServerPlayerEntity target, String what) {
        ServerPlayerEntity p = source.getPlayer();
        ${selfNeeded ? `if (p == null) { source.sendError(Text.literal("Only players can use this command.")); return 0; }` : ""}
        ServerWorld world = source.getWorld();
        Vec3d at = target != null ? target.getEntityPos() : source.getPosition();
        boolean ran = false;
        ${rs.map((r) => `ran |= ${r.id}(p, target, world, at, what, null, null, null);`).join("\n        ")}
        ${feedback ? "" : `if (ran) source.sendFeedback(() -> RuleActions.color(RulesConfig.get("messages.done", "&aDone.")), false);`}
        return ran ? 1 : 0;
    }`);
  }
  return { regs: regs.join("\n"), methods: methods.join("\n"), names: [...cmds.keys()] };
}

export function fabricRules(ctx, rules) {
  const { ident } = ctx;
  const msgs = {};
  const methods = rules.map((r) => { msgs[r.id] = []; return ruleMethod(r, msgs[r.id]); }).join("");
  const cmd = commandCode(rules, ident);
  const needsState = rules.some((r) => ["keepinv"].includes(r.trigger.type));

  const customRules = `package ${ident.pkg};

import com.mojang.brigadier.arguments.IntegerArgumentType;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.entity.event.v1.EntitySleepEvents;
import net.fabricmc.fabric.api.entity.event.v1.ServerLivingEntityEvents;
import net.fabricmc.fabric.api.entity.event.v1.ServerPlayerEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerEntityEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.event.player.AttackEntityCallback;
import net.fabricmc.fabric.api.event.player.PlayerBlockBreakEvents;
import net.fabricmc.fabric.api.event.player.UseBlockCallback;
import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.fabricmc.fabric.api.event.player.UseItemCallback;
import net.fabricmc.fabric.api.message.v1.ServerMessageEvents;
import net.fabricmc.fabric.api.networking.v1.ServerPlayConnectionEvents;
import net.minecraft.block.BlockState;
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.command.argument.EntityArgumentType;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.BlockItem;
import net.minecraft.item.ItemStack;
import net.minecraft.server.command.CommandManager;
import net.minecraft.server.command.ServerCommandSource;
import net.minecraft.server.network.ServerPlayerEntity;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.stat.Stats;
import net.minecraft.text.Text;
import net.minecraft.util.ActionResult;
import net.minecraft.util.Hand;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Vec3d;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Custom rules built from the request. Turn rules off or change their chance, cooldown
 * and messages in config/${ident.id}.properties, then run /${ident.id} reload.
 */
public final class CustomRules {

    private static long tick;
    private static final Map<String, Long> cooldowns = new HashMap<>();
    private static final Set<String> used = new HashSet<>();
    private static final Map<UUID, Boolean> sneaking = new HashMap<>();
    private static final Map<UUID, List<ItemStack>> kept = new HashMap<>();
    private static final Map<UUID, Integer> keptLevels = new HashMap<>();

    private CustomRules() {
    }

    public static void register() {
        CommandRegistrationCallback.EVENT.register((dispatcher, registry, environment) -> {
            dispatcher.register(CommandManager.literal(${J(ident.id)})
                .requires(source -> isOp(source))
                .then(CommandManager.literal("reload").executes(c -> {
                    RulesConfig.load();
                    c.getSource().sendFeedback(() -> RuleActions.color(RulesConfig.get("messages.reloaded", "&aConfig reloaded.")), false);
                    return 1;
                })));
${cmd.regs}
        });
${registerCode(rules, ident)}
    }

    static boolean isOp(ServerCommandSource source) {
        return source.getPlayer() == null || isOp(source.getPlayer());
    }

    static boolean isOp(ServerPlayerEntity p) {
        return p.getEntityWorld().getServer().getPlayerManager().isOperator(p.getPlayerConfigEntry());
    }

    private static boolean gate(String id, ServerPlayerEntity p) {
        String base = "rules." + id + ".";
        if (!RulesConfig.getBool(base + "enabled", true)) return false;
        if (!RuleActions.chance(RulesConfig.getDouble(base + "chance", 100))) return false;
        if (p != null && RulesConfig.getBool(base + "once-per-player", false) && !used.add(id + ":" + p.getUuid())) return false;
        long cooldown = RulesConfig.getInt(base + "cooldown-seconds", 0);
        if (p != null && cooldown > 0) {
            String key = id + ":" + p.getUuid();
            long now = System.currentTimeMillis();
            Long until = cooldowns.get(key);
            if (until != null && until > now) {
                RuleActions.actionBar(p, RulesConfig.get("messages.cooldown", "&cPlease wait {time}s.").replace("{time}", String.valueOf((until - now + 999) / 1000)));
                return false;
            }
            cooldowns.put(key, now + cooldown * 1000L);
        }
        return true;
    }

    private static boolean cause(String name, String filter) {
        return switch (filter) {
            case "FALL" -> name.equals("fall");
            case "FIRE" -> name.equals("inFire") || name.equals("onFire") || name.equals("hotFloor") || name.equals("campfire");
            case "LAVA" -> name.equals("lava");
            case "DROWNING" -> name.equals("drown");
            case "EXPLOSION" -> name.startsWith("explosion") || name.equals("fireworks");
            case "VOID" -> name.equals("outOfWorld");
            case "PROJECTILE" -> name.equals("arrow") || name.equals("trident") || name.equals("thrown") || name.contains("fireball");
            case "LIGHTNING" -> name.equals("lightningBolt");
            case "FREEZE" -> name.equals("freeze");
            case "SUFFOCATION" -> name.equals("inWall");
            default -> true;
        };
    }

    private static int num(String s, int fallback) {
        try {
            int n = Integer.parseInt(s);
            return n < 1 ? fallback : n;
        } catch (NumberFormatException e) {
            return fallback;
        }
    }
${cmd.methods}
${methods}}
`;

  const rulesConfig = `package ${ident.pkg};

import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.entity.LivingEntity;
import net.minecraft.server.network.ServerPlayerEntity;

import java.io.IOException;
import java.io.InputStream;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

/** Reads config/${ident.id}.properties, creating it with defaults on first start. */
public final class RulesConfig {

    private static final Properties PROPS = new Properties();

    private RulesConfig() {
    }

    public static void load() {
        Path file = FabricLoader.getInstance().getConfigDir().resolve(${J(ident.id + ".properties")});
        try {
            if (Files.notExists(file)) {
                Files.createDirectories(file.getParent());
                try (InputStream in = RulesConfig.class.getResourceAsStream(${J(`/${ident.id}-defaults.properties`)})) {
                    if (in != null) Files.copy(in, file);
                }
            }
            PROPS.clear();
            try (Reader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
                PROPS.load(reader);
            }
        } catch (IOException e) {
            ${ident.className}.LOGGER.warn("Could not load {}: {}", file, e.getMessage());
        }
    }

    public static String get(String key, String fallback) {
        return PROPS.getProperty(key, fallback);
    }

    public static boolean getBool(String key, boolean fallback) {
        return Boolean.parseBoolean(PROPS.getProperty(key, String.valueOf(fallback)).trim());
    }

    public static int getInt(String key, int fallback) {
        try {
            return Integer.parseInt(PROPS.getProperty(key, String.valueOf(fallback)).trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    public static double getDouble(String key, double fallback) {
        try {
            return Double.parseDouble(PROPS.getProperty(key, String.valueOf(fallback)).trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    public static String text(String rule, String key, ServerPlayerEntity p, LivingEntity t) {
        return get("rules." + rule + "." + key, "")
                .replace("{player}", p != null ? p.getName().getString() : "")
                .replace("{target}", t != null ? t.getName().getString() : "");
    }
}
`;

  const main = `package ${ident.pkg};

import net.fabricmc.api.ModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** ${ident.displayName}: server-side Fabric mod. Works with vanilla clients. */
public final class ${ident.className} implements ModInitializer {

    public static final String MOD_ID = ${J(ident.id)};
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    @Override
    public void onInitialize() {
        RulesConfig.load();
        CustomRules.register();
        LOGGER.info("${ident.displayName.replace(/"/g, "")} loaded with ${rules.length} rule(s).");
    }
}
`;

  const props = [
    `# ${ident.displayName} settings. Colors use & codes. Run /${ident.id} reload after editing.`,
    "messages.done=&aDone.",
    "messages.reloaded=&aConfig reloaded.",
    "messages.cooldown=&cPlease wait {time}s.",
    "",
  ];
  for (const r of rules) {
    props.push(`# ${describeRule(r)}`);
    props.push(`rules.${r.id}.enabled=true`);
    if (r.trigger.type === "timer") props.push(`rules.${r.id}.every-seconds=${r.trigger.seconds}`);
    props.push(`rules.${r.id}.chance=${r.conditions.chance ?? 100}`);
    props.push(`rules.${r.id}.cooldown-seconds=${r.conditions.cooldown ?? 0}`);
    if (r.conditions.once) props.push(`rules.${r.id}.once-per-player=true`);
    for (const [k, v] of msgs[r.id]) props.push(`rules.${r.id}.${k}=${prop(v)}`);
    props.push("");
  }

  const dir = `src/main/java/${ident.pkg.replace(/\./g, "/")}`;
  const template = fs.readFileSync(path.join(DIR, "templates", "fabric", "RuleActions.java"), "utf8").split("__PKG__").join(ident.pkg);
  const fmj = {
    schemaVersion: 1,
    id: ident.id,
    version: "${version}",
    name: ident.displayName,
    description: ident.description || `${ident.displayName}, made with Plugin Maker`,
    authors: [ident.author],
    license: "All-Rights-Reserved",
    environment: "*",
    entrypoints: { main: [`${ident.pkg}.${ident.className}`] },
    depends: { fabricloader: `>=${ctx.fabric.loader}`, minecraft: `~${ctx.mc}`, java: `>=${ctx.java}`, "fabric-api": "*" },
  };
  void needsState;
  return {
    files: [
      { path: ident.mainPath, content: main },
      { path: `${dir}/CustomRules.java`, content: customRules },
      { path: `${dir}/RulesConfig.java`, content: rulesConfig },
      { path: `${dir}/RuleActions.java`, content: template },
      { path: "src/main/resources/fabric.mod.json", content: JSON.stringify(fmj, null, 2) + "\n" },
      { path: `src/main/resources/${ident.id}-defaults.properties`, content: props.join("\n") + "\n" },
    ],
    commands: cmd.names,
  };
}
