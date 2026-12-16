package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.scheduler.BukkitTask;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Teleports with a warmup that is cancelled by moving or taking damage,
 * and remembers where each player came from (used by /back).
 */
public final class Teleporter implements Listener {

    private final __MAIN__ plugin;
    private final Map<UUID, BukkitTask> pending = new HashMap<>();
    private final Map<UUID, Location> previous = new HashMap<>();

    public Teleporter(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void teleport(Player player, Location to, String doneKey, Object... pairs) {
        cancel(player);
        int warmup = plugin.getConfig().getInt("teleport.warmup-seconds", 3);
        if (warmup <= 0 || player.hasPermission(__MAIN__.PERM + ".bypass.warmup")) {
            go(player, to, doneKey, pairs);
            return;
        }
        Location start = player.getLocation().clone();
        int[] left = {warmup};
        plugin.msg().status(player, "teleport-warmup", "time", left[0]);
        BukkitTask task = Bukkit.getScheduler().runTaskTimer(plugin, () -> {
            if (!player.isOnline()) {
                cancel(player);
                return;
            }
            if (start.getWorld() != player.getWorld() || start.distanceSquared(player.getLocation()) > 0.36) {
                cancel(player);
                plugin.msg().send(player, "teleport-cancelled");
                return;
            }
            left[0]--;
            if (left[0] <= 0) {
                cancel(player);
                go(player, to, doneKey, pairs);
            } else {
                plugin.msg().status(player, "teleport-warmup", "time", left[0]);
            }
        }, 20L, 20L);
        pending.put(player.getUniqueId(), task);
    }

    private void go(Player player, Location to, String doneKey, Object... pairs) {
        previous.put(player.getUniqueId(), player.getLocation().clone());
        player.teleport(to);
        plugin.msg().sound(player, Sound.ENTITY_ENDERMAN_TELEPORT);
        plugin.msg().particles(to.clone().add(0, 1, 0), Particle.PORTAL, 40);
        plugin.msg().send(player, doneKey, pairs);
    }

    public void cancel(Player player) {
        BukkitTask task = pending.remove(player.getUniqueId());
        if (task != null) task.cancel();
    }

    public Location previous(UUID player) {
        return previous.get(player);
    }

    public void setPrevious(UUID player, Location location) {
        previous.put(player, location.clone());
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onDamage(EntityDamageEvent event) {
        if (event.getEntity() instanceof Player player && pending.containsKey(player.getUniqueId())
                && plugin.getConfig().getBoolean("teleport.cancel-on-damage", true)) {
            cancel(player);
            plugin.msg().send(player, "teleport-cancelled");
        }
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        cancel(event.getPlayer());
    }
}
