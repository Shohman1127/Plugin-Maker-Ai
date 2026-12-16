package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.scheduler.BukkitTask;

import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/** Broadcasts the messages from config.yml on a timer. */
public final class AnnouncerModule {

    private final __MAIN__ plugin;
    private BukkitTask task;
    private int next;

    public AnnouncerModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        start();
        plugin.onReload(this::start);
    }

    private void start() {
        if (task != null) task.cancel();
        long interval = Math.max(10, plugin.getConfig().getLong("announcer.interval-seconds", 300)) * 20L;
        task = Bukkit.getScheduler().runTaskTimer(plugin, this::announce, interval, interval);
    }

    private void announce() {
        List<String> messages = plugin.getConfig().getStringList("announcer.messages");
        if (messages.isEmpty() || Bukkit.getOnlinePlayers().isEmpty()) return;
        int index = plugin.getConfig().getBoolean("announcer.random", false)
                ? ThreadLocalRandom.current().nextInt(messages.size())
                : next++ % messages.size();
        String text = Msg.color(plugin.getConfig().getString("announcer.prefix", "") + messages.get(index));
        for (Player p : Bukkit.getOnlinePlayers()) p.sendMessage(text);
    }
}
