package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.entity.Projectile;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerCommandPreprocessEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerQuitEvent;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** Combat tag: blocks escape commands while fighting and punishes logging out. */
public final class CombatModule implements TabExecutor, Listener {

    private final __MAIN__ plugin;
    private final Map<UUID, Long> tagged = new HashMap<>();

    public CombatModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("combat", this);
        plugin.listen(this);
        Bukkit.getScheduler().runTaskTimer(plugin, this::tick, 20L, 20L);
    }

    private long left(UUID id) {
        Long until = tagged.get(id);
        return until == null ? 0 : Math.max(0, (until - System.currentTimeMillis() + 999) / 1000);
    }

    private void tick() {
        for (UUID id : new ArrayList<>(tagged.keySet())) {
            Player p = Bukkit.getPlayer(id);
            long seconds = left(id);
            if (p == null) {
                tagged.remove(id);
            } else if (seconds <= 0) {
                tagged.remove(id);
                plugin.msg().send(p, "combat-untagged");
            } else {
                plugin.msg().status(p, "combat-status", "time", seconds);
            }
        }
    }

    private void tag(Player p) {
        if (p.hasPermission(__MAIN__.PERM + ".combat.bypass")) return;
        boolean wasTagged = tagged.containsKey(p.getUniqueId());
        tagged.put(p.getUniqueId(), System.currentTimeMillis() + plugin.getConfig().getLong("combat.tag-seconds", 15) * 1000L);
        if (!wasTagged) plugin.msg().send(p, "combat-tagged", "time", plugin.getConfig().getLong("combat.tag-seconds", 15));
        if (plugin.getConfig().getBoolean("combat.disable-flight", true) && p.isFlying()) {
            p.setFlying(false);
            p.setAllowFlight(false);
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onHit(EntityDamageByEntityEvent event) {
        if (!(event.getEntity() instanceof Player victim)) return;
        Entity damager = event.getDamager();
        Player attacker = null;
        if (damager instanceof Player p) attacker = p;
        else if (damager instanceof Projectile proj && proj.getShooter() instanceof Player p) attacker = p;
        if (attacker == null || attacker == victim) return;
        tag(victim);
        tag(attacker);
    }

    @EventHandler(ignoreCancelled = true)
    public void onCommand(PlayerCommandPreprocessEvent event) {
        Player p = event.getPlayer();
        if (left(p.getUniqueId()) <= 0) return;
        String root = event.getMessage().substring(1).split(" ")[0].toLowerCase(Locale.ROOT);
        if (root.contains(":")) root = root.substring(root.indexOf(':') + 1);
        if (plugin.getConfig().getStringList("combat.blocked-commands").contains(root)) {
            event.setCancelled(true);
            plugin.msg().send(p, "combat-blocked", "time", left(p.getUniqueId()));
        }
    }

    @EventHandler
    public void onPearl(PlayerInteractEvent event) {
        if (!plugin.getConfig().getBoolean("combat.block-ender-pearls", true)) return;
        if (event.getAction() != Action.RIGHT_CLICK_AIR && event.getAction() != Action.RIGHT_CLICK_BLOCK) return;
        if (event.getItem() == null || event.getItem().getType() != Material.ENDER_PEARL) return;
        if (left(event.getPlayer().getUniqueId()) > 0) {
            event.setCancelled(true);
            plugin.msg().send(event.getPlayer(), "combat-blocked", "time", left(event.getPlayer().getUniqueId()));
        }
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        Player p = event.getPlayer();
        if (left(p.getUniqueId()) > 0 && plugin.getConfig().getBoolean("combat.kill-on-logout", true)) {
            tagged.remove(p.getUniqueId());
            p.setHealth(0);
            plugin.msg().broadcast("combat-logged", "player", p.getName());
        }
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        tagged.remove(event.getEntity().getUniqueId());
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player p)) {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        long seconds = left(p.getUniqueId());
        plugin.msg().send(p, seconds > 0 ? "combat-check-tagged" : "combat-check-safe", "time", seconds);
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        return Collections.emptyList();
    }
}
