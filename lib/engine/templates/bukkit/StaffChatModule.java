package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.player.AsyncPlayerChatEvent;
import org.bukkit.event.player.PlayerJoinEvent;

import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** Private staff chat: /sc <message> or /sc toggle. */
public final class StaffChatModule implements TabExecutor, Listener {

    private final __MAIN__ plugin;
    private final Set<UUID> toggled = ConcurrentHashMap.newKeySet();

    public StaffChatModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("staffchat", this);
        plugin.listen(this);
    }

    private void send(CommandSender from, String message) {
        String line = plugin.msg().format("staffchat-format", "player", from.getName(), "message", message);
        for (Player p : Bukkit.getOnlinePlayers()) {
            if (p.hasPermission(__MAIN__.PERM + ".staffchat")) p.sendMessage(line);
        }
        Bukkit.getConsoleSender().sendMessage(line);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (args.length == 0) {
            plugin.msg().send(sender, "usage", "usage", "/" + label + " <message|toggle>");
            return true;
        }
        if (args.length == 1 && args[0].equalsIgnoreCase("toggle") && sender instanceof Player p) {
            boolean on = toggled.add(p.getUniqueId());
            if (!on) toggled.remove(p.getUniqueId());
            plugin.msg().send(p, on ? "staffchat-on" : "staffchat-off");
            return true;
        }
        send(sender, String.join(" ", args));
        return true;
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onChat(AsyncPlayerChatEvent event) {
        Player p = event.getPlayer();
        if (!toggled.contains(p.getUniqueId())) return;
        if (!p.hasPermission(__MAIN__.PERM + ".staffchat")) {
            toggled.remove(p.getUniqueId());
            return;
        }
        event.setCancelled(true);
        send(p, event.getMessage());
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        Player p = event.getPlayer();
        if (p.hasPermission(__MAIN__.PERM + ".staffchat") && plugin.getConfig().getBoolean("staffchat.announce-staff-join", true)) {
            for (Player other : Bukkit.getOnlinePlayers()) {
                if (other != p && other.hasPermission(__MAIN__.PERM + ".staffchat")) plugin.msg().send(other, "staff-joined", "player", p.getName());
            }
        }
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (args.length == 1) return Util.match(args[0], List.of("toggle"));
        return Collections.emptyList();
    }
}
