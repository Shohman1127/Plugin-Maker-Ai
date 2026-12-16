package __PKG__;

import net.md_5.bungee.api.ChatMessageType;
import net.md_5.bungee.api.chat.TextComponent;
import org.bukkit.Bukkit;
import org.bukkit.ChatColor;
import org.bukkit.Location;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.boss.BarColor;
import org.bukkit.boss.BarStyle;
import org.bukkit.boss.BossBar;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.file.FileConfiguration;
import org.bukkit.entity.Player;
import org.bukkit.scheduler.BukkitTask;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Messages, colors and feedback. Every player-facing text comes from the
 * "messages" section of config.yml, so server owners can translate it.
 */
public final class Msg {

    private final __MAIN__ plugin;
    private String prefix;
    private String primary;
    private String accent;
    private String feedback;
    private boolean effects;
    private final Map<UUID, BossBar> bars = new HashMap<>();
    private final Map<UUID, BukkitTask> barTimers = new HashMap<>();

    public Msg(__MAIN__ plugin) {
        this.plugin = plugin;
        reload();
    }

    public void reload() {
        FileConfiguration c = plugin.getConfig();
        prefix = c.getString("prefix", "");
        primary = c.getString("colors.primary", "&a");
        accent = c.getString("colors.accent", "&6");
        feedback = c.getString("feedback", "actionbar");
        effects = c.getBoolean("effects", true);
    }

    public static String color(String text) {
        return ChatColor.translateAlternateColorCodes('&', text == null ? "" : text);
    }

    /** Formats a message from config with {placeholders}. Pass key/value pairs. */
    public String format(String key, Object... pairs) {
        String text = plugin.getConfig().getString("messages." + key, key);
        text = text.replace("{p}", primary).replace("{a}", accent);
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            text = text.replace("{" + pairs[i] + "}", String.valueOf(pairs[i + 1]));
        }
        return color(text);
    }

    public void send(CommandSender to, String key, Object... pairs) {
        to.sendMessage(color(prefix) + format(key, pairs));
    }

    public void broadcast(String key, Object... pairs) {
        String text = color(prefix) + format(key, pairs);
        for (Player p : Bukkit.getOnlinePlayers()) p.sendMessage(text);
        Bukkit.getConsoleSender().sendMessage(text);
    }

    /** Short status text (timers, cooldowns) shown the way the owner chose. */
    public void status(Player player, String key, Object... pairs) {
        String text = format(key, pairs);
        switch (feedback) {
            case "chat" -> player.sendMessage(color(prefix) + text);
            case "title" -> player.sendTitle("", text, 0, 30, 10);
            case "bossbar" -> bossBar(player, text);
            default -> actionBar(player, text);
        }
    }

    public void actionBar(Player player, String text) {
        player.spigot().sendMessage(ChatMessageType.ACTION_BAR, TextComponent.fromLegacyText(text));
    }

    public void bossBar(Player player, String text) {
        BossBar bar = bars.computeIfAbsent(player.getUniqueId(), id -> {
            BossBar created = Bukkit.createBossBar("", BarColor.YELLOW, BarStyle.SOLID);
            created.addPlayer(player);
            return created;
        });
        bar.setTitle(text);
        bar.setVisible(true);
        BukkitTask old = barTimers.remove(player.getUniqueId());
        if (old != null) old.cancel();
        barTimers.put(player.getUniqueId(), Bukkit.getScheduler().runTaskLater(plugin, () -> {
            BossBar b = bars.remove(player.getUniqueId());
            if (b != null) b.removeAll();
            barTimers.remove(player.getUniqueId());
        }, 30L));
    }

    public void clearBars() {
        for (BossBar bar : bars.values()) bar.removeAll();
        bars.clear();
    }

    public void sound(Player player, Sound sound) {
        if (effects) player.playSound(player.getLocation(), sound, 1f, 1f);
    }

    public void particles(Location at, Particle particle, int count) {
        if (effects && at.getWorld() != null) {
            at.getWorld().spawnParticle(particle, at, count, 0.4, 0.6, 0.4, 0.02);
        }
    }

    public boolean effects() {
        return effects;
    }

    /** 75 -> "1m 15s". */
    public static String time(long seconds) {
        if (seconds < 60) return seconds + "s";
        long h = seconds / 3600, m = (seconds % 3600) / 60, s = seconds % 60;
        if (h > 0) return h + "h " + m + "m";
        return s == 0 ? m + "m" : m + "m " + s + "s";
    }
}
