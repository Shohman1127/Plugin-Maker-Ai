package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerRespawnEvent;

import java.util.Collections;
import java.util.List;

/** /spawn and /setspawn, plus optional spawn on first join and respawn. */
public final class SpawnModule implements TabExecutor, Listener {

    private final __MAIN__ plugin;

    public SpawnModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("spawn", this);
        plugin.register("setspawn", this);
        plugin.listen(this);
    }

    private Location spawn() {
        Location loc = null;
        try {
            loc = plugin.data().yaml().getLocation("spawn");
        } catch (IllegalArgumentException ignored) {
            // world no longer exists
        }
        if (loc == null || loc.getWorld() == null) loc = Bukkit.getWorlds().get(0).getSpawnLocation().add(0.5, 0, 0.5);
        return loc;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player p)) {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        if (command.getName().equalsIgnoreCase("setspawn")) {
            plugin.data().set("spawn", p.getLocation());
            plugin.data().save();
            plugin.msg().send(p, "spawn-set");
            return true;
        }
        long left = plugin.cooldowns().remaining("spawn", p.getUniqueId());
        if (left > 0 && !p.hasPermission(__MAIN__.PERM + ".bypass.cooldown")) {
            plugin.msg().status(p, "cooldown", "time", Msg.time(left));
            return true;
        }
        plugin.cooldowns().start("spawn", p.getUniqueId(), plugin.getConfig().getLong("spawn.cooldown-seconds", 0));
        plugin.teleporter().teleport(p, spawn(), "spawn-teleported");
        return true;
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        Player p = event.getPlayer();
        boolean first = !p.hasPlayedBefore() && plugin.getConfig().getBoolean("spawn.teleport-on-first-join", true);
        if (first || plugin.getConfig().getBoolean("spawn.teleport-on-every-join", false)) {
            Bukkit.getScheduler().runTask(plugin, () -> p.teleport(spawn()));
        }
    }

    @EventHandler
    public void onRespawn(PlayerRespawnEvent event) {
        if (plugin.getConfig().getBoolean("spawn.respawn-at-spawn", true) && !event.isBedSpawn() && !event.isAnchorSpawn()) {
            event.setRespawnLocation(spawn());
        }
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        return Collections.emptyList();
    }
}
