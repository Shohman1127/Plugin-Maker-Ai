package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Sound;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;

/** Custom join/quit messages, a first-join broadcast, a welcome title and MOTD lines. */
public final class JoinModule implements Listener {

    private final __MAIN__ plugin;

    public JoinModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.listen(this);
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        Player p = event.getPlayer();
        boolean first = !p.hasPlayedBefore();
        if (first) {
            event.setJoinMessage(plugin.msg().format("first-join", "player", p.getName(), "count", Bukkit.getOfflinePlayers().length));
        } else {
            event.setJoinMessage(plugin.msg().format("join", "player", p.getName()));
        }
        if (plugin.getConfig().getBoolean("join.welcome-title", true)) {
            p.sendTitle(plugin.msg().format("welcome-title", "player", p.getName()),
                    plugin.msg().format("welcome-subtitle", "player", p.getName()), 10, 60, 20);
        }
        for (String line : plugin.getConfig().getStringList("join.motd")) {
            p.sendMessage(Msg.color(line.replace("{player}", p.getName())
                    .replace("{online}", String.valueOf(Bukkit.getOnlinePlayers().size()))));
        }
        plugin.msg().sound(p, Sound.ENTITY_PLAYER_LEVELUP);
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        event.setQuitMessage(plugin.msg().format("quit", "player", event.getPlayer().getName()));
    }
}
