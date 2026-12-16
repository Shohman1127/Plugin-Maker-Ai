// Generates CustomRules.java (Paper / Spigot) from parsed rules.
import { describeRule } from "./rules.js";

const J = (s) => JSON.stringify(String(s)); // JSON string escapes are valid Java string literals
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

const PLAYER_ONLY = new Set(["give", "xp", "feed", "message", "title", "actionbar", "fly", "gamemode", "kick", "tpspawn", "tprandom", "tpup", "tptarget"]);
const LOCATION = new Set(["lightning", "explosion", "spawnmob", "sound", "particles", "dropitem", "time", "weather"]);

/** Wraps an action body for its scope. `who` is the Java variable to use inside. */
function scoped(a, body) {
  const playerOnly = PLAYER_ONLY.has(a.type);
  if (a.scope === "all") return `for (Player each : Bukkit.getOnlinePlayers()) { ${body("each")} }`;
  if (a.scope === "target") {
    return playerOnly ? `if (t instanceof Player tp) { ${body("tp")} }` : `if (t != null) { ${body("t")} }`;
  }
  if (a.scope === "here") return `if (here != null) { ${body(null)} }`;
  return `if (p != null) { ${body("p")} }`;
}

function locOf(who) {
  return who ? `${who}.getLocation()` : "here";
}

function actionCode(r, a, idx, msgKeys) {
  const id = r.id;
  const amountExpr = (def) => (r.trigger.type === "command" && r.trigger.amountArg ? `num(what, ${def})` : String(def));
  switch (a.type) {
    case "message": {
      const k = `message-${idx}`;
      msgKeys.push([k, a.text]);
      return scoped(a, (w) => `${w}.sendMessage(text(${J(id)}, ${J(k)}, p, t));`);
    }
    case "broadcast": {
      const k = `broadcast-${idx}`;
      msgKeys.push([k, a.text]);
      return `{ String line = text(${J(id)}, ${J(k)}, p, t); for (Player each : Bukkit.getOnlinePlayers()) each.sendMessage(line); Bukkit.getConsoleSender().sendMessage(line); }`;
    }
    case "title": {
      const k = `title-${idx}`;
      msgKeys.push([k, a.text]);
      return scoped(a, (w) => `${w}.sendTitle(text(${J(id)}, ${J(k)}, p, t), "", 10, 60, 20);`);
    }
    case "actionbar": {
      const k = `actionbar-${idx}`;
      msgKeys.push([k, a.text]);
      return scoped(a, (w) => `plugin.msg().actionBar(${w}, text(${J(id)}, ${J(k)}, p, t));`);
    }
    case "give": return scoped(a, (w) => `RuleActions.give(${w}, ${J(a.material)}, ${amountExpr(a.amount)});`);
    case "dropitem": return scoped(a, (w) => `RuleActions.drop(${locOf(w)}, ${J(a.material)}, ${amountExpr(a.amount)});`);
    case "xp": return scoped(a, (w) => `RuleActions.xp(${w}, ${amountExpr(a.amount)}, ${a.levels});`);
    case "heal": return scoped(a, (w) => `RuleActions.heal(${w}, ${a.hearts ?? 0});`);
    case "feed": return scoped(a, (w) => `RuleActions.feed(${w});`);
    case "damage": return scoped(a, (w) => `RuleActions.damage(${w}, ${amountExpr(a.hearts)}, ${a.scope === "target" ? "p" : "null"});`);
    case "kill": return scoped(a, (w) => `RuleActions.kill(${w});`);
    case "effect": return scoped(a, (w) => `RuleActions.effect(${w}, ${J(a.effect)}, ${a.seconds}, ${a.level});`);
    case "cleareffects": return scoped(a, (w) => `RuleActions.clearEffects(${w});`);
    case "lightning": return scoped(a, (w) => `RuleActions.lightning(${locOf(w)}, ${a.harmless});`);
    case "explosion": return scoped(a, (w) => `RuleActions.explode(${locOf(w)}, ${a.power}f, ${a.breakBlocks}, p);`);
    case "fire": return scoped(a, (w) => (w ? `RuleActions.fire(${w}, ${a.seconds});` : ""));
    case "launch": return scoped(a, (w) => (w ? `RuleActions.launch(${w}, ${a.power.toFixed(2)});` : ""));
    case "dash": return scoped(a, (w) => (w ? `RuleActions.dash(${w}, ${a.power});` : ""));
    case "knockback": return scoped(a, (w) => (w ? `RuleActions.knockback(${w}, p != null ? p.getLocation() : ${w}.getLocation(), ${a.power});` : ""));
    case "tpspawn": return scoped(a, (w) => `RuleActions.toSpawn(${w});`);
    case "tprandom": return scoped(a, (w) => `RuleActions.randomTeleport(${w}, ${a.radius});`);
    case "tpup": return scoped(a, (w) => `RuleActions.up(${w}, ${a.blocks});`);
    case "tptarget": return `if (p != null && t != null) p.teleport(t.getLocation());`;
    case "spawnmob": return scoped(a, (w) => `RuleActions.spawn(${locOf(w)}, ${J(a.entity)}, ${amountExpr(a.amount)});`);
    case "sound": return scoped(a, (w) => `RuleActions.sound(${locOf(w)}, ${J(a.sound)});`);
    case "particles": return scoped(a, (w) => `RuleActions.particles(${locOf(w)}, ${J(a.particle)});`);
    case "fly": return scoped(a, (w) => `RuleActions.fly(${w}, ${a.toggle || r.trigger.type === "command"});`);
    case "gamemode": return scoped(a, (w) => `RuleActions.gamemode(${w}, ${J(a.mode)});`);
    case "kick": return scoped(a, (w) => `RuleActions.kick(${w}, Msg.color(${J(a.text)}));`);
    case "time": return `if (here != null && here.getWorld() != null) here.getWorld().setTime(${a.time}L);`;
    case "weather": return `if (here != null && here.getWorld() != null) { here.getWorld().setStorm(${a.storm}); if (!${a.storm}) here.getWorld().setThundering(false); }`;
    case "extradrops":
      if (r.trigger.type === "break") return `if (p != null && here != null) RuleActions.extraBlockDrops(here.getBlock(), p, ${a.multiplier});`;
      return `RuleActions.extraDrops(mobDrops, ${a.multiplier});`;
    case "console": return `RuleActions.console(${J(a.command)}.replace("{player}", p != null ? p.getName() : "").replace("{target}", t != null ? t.getName() : ""));`;
    case "cancel": return `if (ev != null) ev.setCancelled(true);`;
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
    case "use": case "consume": case "craft": return t.material === "#ANY" ? "true" : `what.equals(${J(t.material)})`;
    case "damage": return t.cause ? `RuleActions.cause(what, ${J(t.cause)})` : "true";
    case "chat": return `what.toLowerCase(java.util.Locale.ROOT).contains(${J(t.word)})`;
    default: return "true";
  }
}

function conditionCode(r, perm) {
  const c = r.conditions;
  const parts = [];
  if (c.op && r.trigger.type !== "command") parts.push(`(p != null && p.hasPermission(${J(perm + ".admin")}))`);
  if (c.permission) parts.push(`(p != null && p.hasPermission(${J(c.permission)}))`);
  if (c.holding) parts.push(`RuleActions.holding(p, ${J(c.holding)})`);
  if (c.sneaking) parts.push("(p != null && p.isSneaking())");
  if (c.healthBelow) parts.push(`(p != null && p.getHealth() < ${c.healthBelow * 2})`);
  if (c.world) parts.push(`RuleActions.world(p != null ? p : t, ${J(c.world)})`);
  if (c.time) parts.push(`(here != null && here.getWorld() != null && ${c.time === "night" ? "" : "!"}RuleActions.night(here.getWorld()))`);
  if (c.raining) parts.push("(here != null && here.getWorld() != null && here.getWorld().hasStorm())");
  return parts.length ? parts.join(" && ") : "true";
}

function ruleMethod(r, perm, msgKeys) {
  const body = r.actions.map((a, i) => "        " + actionCode(r, a, i + 1, msgKeys)).join("\n");
  return `
    /** ${describeRule(r).replace(/\*\//g, "* /")} */
    private boolean ${r.id}(Player p, LivingEntity t, Location at, String what, Cancellable ev) {
        Location here = at != null ? at : p != null ? p.getLocation() : t != null ? t.getLocation() : null;
        if (!(${filterCode(r)})) return false;
        if (!(${conditionCode(r, perm)})) return false;
        if (!gate(${J(r.id)}, p)) return false;
${body}
        return true;
    }
`;
}

const call = (rs, args) => rs.map((r) => `${r.id}(${args});`).join(" ");

function handlers(rules) {
  const by = (type) => rules.filter((r) => r.trigger.type === type);
  const out = [];
  const add = (type, code) => { if (by(type).length) out.push(code(by(type))); };

  add("join", (rs) => `    @EventHandler
    public void onJoin(PlayerJoinEvent e) {
        Player p = e.getPlayer();
        String what = p.hasPlayedBefore() ? "" : "first";
        Bukkit.getScheduler().runTaskLater(plugin, () -> { if (p.isOnline()) { ${call(rs, "p, null, null, what, null")} } }, 10L);
    }`);
  add("quit", (rs) => `    @EventHandler
    public void onQuit(PlayerQuitEvent e) {
        Player p = e.getPlayer();
        ${call(rs, "p, null, null, \"\", null")}
    }`);
  if (by("death").length || by("keepinv").length) {
    out.push(`    @EventHandler(priority = EventPriority.HIGH)
    public void onDeath(PlayerDeathEvent e) {
        Player p = e.getEntity();
        ${by("keepinv").map((r) => `if (${r.id}(p, p.getKiller(), p.getLocation(), "", null)) { e.setKeepInventory(true); e.setKeepLevel(true); e.getDrops().clear(); e.setDroppedExp(0); }`).join("\n        ")}
        ${call(by("death"), "p, p.getKiller(), p.getLocation(), \"\", null")}
    }`);
  }
  add("kill", (rs) => `    @EventHandler
    public void onKill(EntityDeathEvent e) {
        LivingEntity t = e.getEntity();
        Player p = t.getKiller();
        if (p == null || p == t) return;
        mobDrops = e.getDrops();
        ${call(rs, "p, t, t.getLocation(), t.getType().name(), null")}
        mobDrops = null;
    }`);
  add("respawn", (rs) => `    @EventHandler
    public void onRespawn(PlayerRespawnEvent e) {
        Player p = e.getPlayer();
        Bukkit.getScheduler().runTask(plugin, () -> { ${call(rs, "p, null, p.getLocation(), \"\", null")} });
    }`);
  add("break", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onBreak(BlockBreakEvent e) {
        Location at = e.getBlock().getLocation().add(0.5, 0.5, 0.5);
        ${call(rs, "e.getPlayer(), null, at, e.getBlock().getType().name(), e")}
    }`);
  add("place", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onPlace(BlockPlaceEvent e) {
        Location at = e.getBlockPlaced().getLocation().add(0.5, 0.5, 0.5);
        ${call(rs, "e.getPlayer(), null, at, e.getBlockPlaced().getType().name(), e")}
    }`);
  add("consume", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onConsume(PlayerItemConsumeEvent e) {
        ${call(rs, "e.getPlayer(), null, null, e.getItem().getType().name(), e")}
    }`);
  if (by("use").length || by("useblock").length) {
    out.push(`    @EventHandler
    public void onUse(PlayerInteractEvent e) {
        if (e.getHand() != EquipmentSlot.HAND) return;
        if (e.getAction() != Action.RIGHT_CLICK_AIR && e.getAction() != Action.RIGHT_CLICK_BLOCK) return;
        Player p = e.getPlayer();
        String item = e.getItem() == null ? "AIR" : e.getItem().getType().name();
        ${call(by("use"), "p, null, null, item, e")}
        if (e.getClickedBlock() != null) {
            Location at = e.getClickedBlock().getLocation().add(0.5, 0.5, 0.5);
            ${call(by("useblock"), "p, null, at, e.getClickedBlock().getType().name(), e")}
        }
    }`);
  }
  add("useentity", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onUseEntity(PlayerInteractEntityEvent e) {
        if (e.getHand() != EquipmentSlot.HAND || !(e.getRightClicked() instanceof LivingEntity t)) return;
        ${call(rs, "e.getPlayer(), t, t.getLocation(), t.getType().name(), e")}
    }`);
  add("attack", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onAttack(EntityDamageByEntityEvent e) {
        if (!(e.getEntity() instanceof LivingEntity t)) return;
        Player p = null;
        boolean projectile = false;
        if (e.getDamager() instanceof Player direct) p = direct;
        else if (e.getDamager() instanceof Projectile proj && proj.getShooter() instanceof Player shooter) { p = shooter; projectile = true; }
        if (p == null || p == t) return;
        final Player attacker = p;
        ${rs.map((r) => `${r.trigger.projectile ? "if (projectile) " : ""}${r.id}(attacker, t, t.getLocation(), t.getType().name(), e);`).join("\n        ")}
    }`);
  add("damage", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onDamage(EntityDamageEvent e) {
        if (!(e.getEntity() instanceof Player p)) return;
        ${call(rs, "p, null, p.getLocation(), e.getCause().name(), e")}
    }`);
  add("chat", (rs) => `    @EventHandler
    public void onChat(AsyncPlayerChatEvent e) {
        Player p = e.getPlayer();
        String what = e.getMessage();
        Bukkit.getScheduler().runTask(plugin, () -> { ${call(rs, "p, null, p.getLocation(), what, null")} });
    }`);
  add("sneak", (rs) => `    @EventHandler
    public void onSneak(PlayerToggleSneakEvent e) {
        if (!e.isSneaking()) return;
        ${call(rs, "e.getPlayer(), null, null, \"\", e")}
    }`);
  add("fish", (rs) => `    @EventHandler
    public void onFish(PlayerFishEvent e) {
        if (e.getState() != PlayerFishEvent.State.CAUGHT_FISH) return;
        ${call(rs, "e.getPlayer(), null, null, \"\", null")}
    }`);
  add("sleep", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onSleep(PlayerBedEnterEvent e) {
        ${call(rs, "e.getPlayer(), null, e.getBed().getLocation(), \"\", e")}
    }`);
  add("levelup", (rs) => `    @EventHandler
    public void onLevel(PlayerLevelChangeEvent e) {
        if (e.getNewLevel() <= e.getOldLevel()) return;
        ${call(rs, "e.getPlayer(), null, null, String.valueOf(e.getNewLevel()), null")}
    }`);
  add("jump", (rs) => `    @EventHandler
    public void onJump(PlayerStatisticIncrementEvent e) {
        if (e.getStatistic() != Statistic.JUMP) return;
        ${call(rs, "e.getPlayer(), null, null, \"\", null")}
    }`);
  add("hunger", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onHunger(FoodLevelChangeEvent e) {
        if (!(e.getEntity() instanceof Player p)) return;
        if (e.getFoodLevel() >= p.getFoodLevel()) return;
        ${rs.map((r) => `if (${r.id}(p, null, null, "", null)) { e.setCancelled(true); p.setFoodLevel(20); p.setSaturation(20f); }`).join("\n        ")}
    }`);
  add("explode", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onExplode(EntityExplodeEvent e) {
        ${rs.map((r) => `if (${r.id}(null, null, e.getLocation(), e.getEntityType().name(), null)) e.blockList().clear();`).join("\n        ")}
    }

    @EventHandler(ignoreCancelled = true)
    public void onBlockExplode(BlockExplodeEvent e) {
        ${rs.map((r) => `if (${r.id}(null, null, e.getBlock().getLocation(), "", null)) e.blockList().clear();`).join("\n        ")}
    }`);
  add("spawn", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onSpawn(CreatureSpawnEvent e) {
        ${call(rs, "null, e.getEntity(), e.getLocation(), e.getEntityType().name(), e")}
    }`);
  add("drop", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onDropItem(PlayerDropItemEvent e) {
        ${call(rs, "e.getPlayer(), null, null, e.getItemDrop().getItemStack().getType().name(), e")}
    }`);
  add("craft", (rs) => `    @EventHandler(ignoreCancelled = true)
    public void onCraft(CraftItemEvent e) {
        if (!(e.getWhoClicked() instanceof Player p)) return;
        ${call(rs, "p, null, null, e.getRecipe().getResult().getType().name(), e")}
    }`);
  return out.join("\n\n");
}

function commandCode(rules, perm) {
  const cmds = new Map();
  for (const r of rules.filter((x) => x.trigger.type === "command")) {
    if (!cmds.has(r.trigger.name)) cmds.set(r.trigger.name, []);
    cmds.get(r.trigger.name).push(r);
  }
  if (!cmds.size) return { exec: "", names: [] };
  const cases = [...cmds.entries()].map(([name, rs]) => {
    const needsTarget = rs.some((r) => r.trigger.targetArg);
    const needsAmount = rs.some((r) => r.trigger.amountArg);
    const usage = `/${name}${needsTarget ? " <player>" : ""}${needsAmount ? " <amount>" : ""}`;
    const selfNeeded = rs.some((r) => r.actions.some((a) => a.scope === "subject"));
    const hasFeedback = rs.some((r) => r.actions.some((a) => ["message", "broadcast", "title", "actionbar"].includes(a.type)));
    return `            case ${J(name)} -> {
                ${needsTarget ? `if (args.length < 1) { plugin.msg().send(sender, "usage", "usage", ${J(usage)}); return true; }
                Player target = Util.online(args[0]);
                if (target == null) { plugin.msg().send(sender, "player-not-found", "player", args[0]); return true; }` : "Player target = null;"}
                ${selfNeeded || !needsTarget ? `if (p == null${needsTarget ? " && false" : ""}) { plugin.msg().send(sender, "players-only"); return true; }` : ""}
                String what = args.length > ${needsTarget ? 1 : 0} ? args[${needsTarget ? 1 : 0}] : "";
                Location at = target != null ? target.getLocation() : p != null ? p.getLocation() : null;
                boolean ran = false;
                ${rs.map((r) => `ran |= ${r.id}(p, target, at, what, null);`).join("\n                ")}
                ${hasFeedback ? "" : `if (ran) plugin.msg().send(sender, "rule-done", "command", ${J(name)}${needsTarget ? `, "target", target.getName()` : ""});`}
            }`;
  });
  const tabs = [...cmds.entries()].filter(([, rs]) => rs.some((r) => r.trigger.targetArg)).map(([n]) => J(n));
  return {
    names: [...cmds.keys()],
    usages: Object.fromEntries([...cmds.entries()].map(([n, rs]) => [n, `/${n}${rs.some((r) => r.trigger.targetArg) ? " <player>" : ""}${rs.some((r) => r.trigger.amountArg) ? " <amount>" : ""}`])),
    exec: `
    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        Player p = sender instanceof Player self ? self : null;
        switch (command.getName().toLowerCase(java.util.Locale.ROOT)) {
${cases.join("\n")}
            default -> { }
        }
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (args.length == 1 && List.of(${tabs.join(", ")}).contains(command.getName().toLowerCase(java.util.Locale.ROOT))) return Util.players(args[0]);
        return Collections.emptyList();
    }
`,
  };
}

export function bukkitRules(ctx, rules) {
  const { ident } = ctx;
  const perm = ctx.options.permissionPrefix || ident.id;
  const msgKeys = {};
  const methods = rules.map((r) => {
    msgKeys[r.id] = [];
    return ruleMethod(r, perm, msgKeys[r.id]);
  }).join("");
  const timers = rules.filter((r) => r.trigger.type === "timer");
  const cmd = commandCode(rules, perm);
  const hasCommands = cmd.names.length > 0;

  const java = `package ${ident.pkg};

import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.Statistic;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.entity.Projectile;
import org.bukkit.event.Cancellable;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockExplodeEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.CreatureSpawnEvent;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityDeathEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.entity.FoodLevelChangeEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.inventory.CraftItemEvent;
import org.bukkit.event.player.AsyncPlayerChatEvent;
import org.bukkit.event.player.PlayerBedEnterEvent;
import org.bukkit.event.player.PlayerDropItemEvent;
import org.bukkit.event.player.PlayerFishEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerItemConsumeEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerLevelChangeEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.player.PlayerRespawnEvent;
import org.bukkit.event.player.PlayerStatisticIncrementEvent;
import org.bukkit.event.player.PlayerToggleSneakEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.scheduler.BukkitTask;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Custom rules built from the request. Every rule can be turned off, and its chance,
 * cooldown and messages changed, under "rules" in config.yml.
 */
@SuppressWarnings("deprecation")
public final class CustomRules implements Listener${hasCommands ? ", TabExecutor" : ""} {

    private final ${ident.className} plugin;
    private final List<BukkitTask> timers = new ArrayList<>();
    private List<ItemStack> mobDrops;

    public CustomRules(${ident.className} plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.listen(this);
${cmd.names.map((n) => `        plugin.register(${J(n)}, this);`).join("\n")}
        startTimers();
        plugin.onReload(this::startTimers);
    }

    private void startTimers() {
        for (BukkitTask task : timers) task.cancel();
        timers.clear();
${timers.map((r) => {
    const perPlayer = r.actions.some((a) => a.scope === "subject" || a.scope === "all");
    const body = perPlayer && r.actions.every((a) => a.scope !== "all")
      ? `for (Player each : Bukkit.getOnlinePlayers()) ${r.id}(each, null, each.getLocation(), "", null);`
      : `if (!Bukkit.getOnlinePlayers().isEmpty()) ${r.id}(null, null, Bukkit.getWorlds().get(0).getSpawnLocation(), "", null);`;
    return `        long ${r.id}Every = Math.max(1, plugin.getConfig().getLong("rules.${r.id}.every-seconds", ${r.trigger.seconds})) * 20L;
        timers.add(Bukkit.getScheduler().runTaskTimer(plugin, () -> { ${body} }, ${r.id}Every, ${r.id}Every));`;
  }).join("\n")}
    }

    /** Checks the rule's enabled flag, chance, cooldown and one-time use. */
    private boolean gate(String id, Player p) {
        String base = "rules." + id + ".";
        if (!plugin.getConfig().getBoolean(base + "enabled", true)) return false;
        if (!RuleActions.chance(plugin.getConfig().getDouble(base + "chance", 100))) return false;
        if (p != null && plugin.getConfig().getBoolean(base + "once-per-player", false)) {
            String path = "rules-used." + id + "." + p.getUniqueId();
            if (plugin.data().yaml().getBoolean(path)) return false;
            plugin.data().set(path, true);
        }
        long cooldown = plugin.getConfig().getLong(base + "cooldown-seconds", 0);
        if (p != null && cooldown > 0 && !p.hasPermission(${ident.className}.PERM + ".bypass.cooldown")) {
            long left = plugin.cooldowns().remaining("rule:" + id, p.getUniqueId());
            if (left > 0) {
                plugin.msg().status(p, "cooldown", "time", Msg.time(left));
                return false;
            }
            plugin.cooldowns().start("rule:" + id, p.getUniqueId(), cooldown);
        }
        return true;
    }

    private String text(String id, String key, Player p, LivingEntity t) {
        String raw = plugin.getConfig().getString("rules." + id + "." + key, "");
        String colors = raw.replace("{p}", plugin.getConfig().getString("colors.primary", "&a"))
                .replace("{a}", plugin.getConfig().getString("colors.accent", "&6"))
                .replace("{player}", p != null ? p.getName() : "")
                .replace("{target}", t != null ? t.getName() : "");
        return Msg.color(colors);
    }

    private static int num(String s, int fallback) {
        Integer n = Util.parseInt(s);
        return n == null || n < 1 ? fallback : n;
    }
${cmd.exec}
${handlers(rules)}
${methods}}
`;

  // config section
  const cfg = ["rules:"];
  for (const r of rules) {
    cfg.push(`  # ${describeRule(r).replace(/\n/g, " ")}`);
    cfg.push(`  ${r.id}:`);
    cfg.push("    enabled: true");
    if (r.trigger.type === "timer") cfg.push(`    every-seconds: ${r.trigger.seconds}`);
    cfg.push(`    chance: ${r.conditions.chance ?? 100}`);
    cfg.push(`    cooldown-seconds: ${r.conditions.cooldown ?? 0}`);
    if (r.conditions.once) cfg.push("    once-per-player: true");
    for (const [k, v] of msgKeys[r.id]) cfg.push(`    ${k}: ${q(v)}`);
  }

  // plugin.yml commands + permissions
  const playerDefault = ctx.options.defaultPermission === "op" ? "op" : "true";
  const commands = cmd.names.map((name) => {
    const rs = rules.filter((r) => r.trigger.type === "command" && r.trigger.name === name);
    const admin = rs.some((r) => r.conditions.op);
    return {
      name,
      desc: rs[0].sentence.slice(0, 120),
      usage: cmd.usages[name],
      perm: admin ? `${perm}.admin` : `${perm}.command.${name}`,
      permDefault: admin ? null : playerDefault,
    };
  });

  return { java, config: cfg.join("\n"), commands };
}
