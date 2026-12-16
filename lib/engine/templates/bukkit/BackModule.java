package __PKG__;

import org.bukkit.Location;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;

import java.util.Collections;
import java.util.List;

/** /back returns to the last death or teleport location. */
public final class BackModule implements TabExecutor, Listener {

    private final __MAIN__ plugin;

    public BackModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("back", this);
        plugin.listen(this);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player p)) {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        Location target = plugin.teleporter().previous(p.getUniqueId());
        if (target == null || target.getWorld() == null) {
            plugin.msg().send(p, "back-none");
            return true;
        }
        long left = plugin.cooldowns().remaining("back", p.getUniqueId());
        if (left > 0 && !p.hasPermission(__MAIN__.PERM + ".bypass.cooldown")) {
            plugin.msg().status(p, "cooldown", "time", Msg.time(left));
            return true;
        }
        plugin.cooldowns().start("back", p.getUniqueId(), plugin.getConfig().getLong("back.cooldown-seconds", 30));
        plugin.teleporter().teleport(p, target, "back-teleported");
        return true;
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        Player p = event.getEntity();
        if (!p.hasPermission(__MAIN__.PERM + ".back")) return;
        plugin.teleporter().setPrevious(p.getUniqueId(), p.getLocation());
        if (plugin.getConfig().getBoolean("back.death-hint", true)) {
            plugin.msg().send(p, "back-death-hint", "coords", Util.coords(p.getLocation()));
        }
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        return Collections.emptyList();
    }
}
