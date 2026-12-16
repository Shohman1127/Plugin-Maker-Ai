package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.OfflinePlayer;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.scheduler.BukkitTask;
import org.bukkit.scoreboard.Criteria;
import org.bukkit.scoreboard.DisplaySlot;
import org.bukkit.scoreboard.Objective;
import org.bukkit.scoreboard.Scoreboard;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Kills, deaths and kill streaks with /stats, /topkills and an optional sidebar. */
public final class StatsModule implements TabExecutor, Listener {

    private final __MAIN__ plugin;
    private BukkitTask boardTask;

    public StatsModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("stats", this);
        plugin.register("topkills", this);
        plugin.listen(this);
        startBoard();
        plugin.onReload(this::startBoard);
        plugin.onShutdown(() -> {
            for (Player p : Bukkit.getOnlinePlayers()) p.setScoreboard(Bukkit.getScoreboardManager().getMainScoreboard());
        });
    }

    private int get(UUID id, String stat) {
        return plugin.data().yaml().getInt(DataStore.player(id, "stats." + stat), 0);
    }

    private void add(UUID id, String stat, int amount) {
        plugin.data().set(DataStore.player(id, "stats." + stat), get(id, stat) + amount);
    }

    private String kdr(UUID id) {
        int deaths = get(id, "deaths");
        double ratio = deaths == 0 ? get(id, "kills") : (double) get(id, "kills") / deaths;
        return String.format(Locale.ROOT, "%.2f", ratio);
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        Player victim = event.getEntity();
        add(victim.getUniqueId(), "deaths", 1);
        int lostStreak = get(victim.getUniqueId(), "streak");
        plugin.data().set(DataStore.player(victim.getUniqueId(), "stats.streak"), 0);
        Player killer = victim.getKiller();
        if (killer == null || killer == victim) return;
        add(killer.getUniqueId(), "kills", 1);
        add(killer.getUniqueId(), "streak", 1);
        int streak = get(killer.getUniqueId(), "streak");
        if (streak > get(killer.getUniqueId(), "best-streak")) {
            plugin.data().set(DataStore.player(killer.getUniqueId(), "stats.best-streak"), streak);
        }
        int every = plugin.getConfig().getInt("stats.announce-streak-every", 5);
        if (every > 0 && streak % every == 0) plugin.msg().broadcast("streak", "player", killer.getName(), "streak", streak);
        if (every > 0 && lostStreak >= every) {
            plugin.msg().broadcast("streak-ended", "player", killer.getName(), "victim", victim.getName(), "streak", lostStreak);
        }
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (command.getName().equalsIgnoreCase("topkills")) {
            List<String> ids = new ArrayList<>(plugin.data().playerIds());
            ids.sort((a, b) -> Integer.compare(get(UUID.fromString(b), "kills"), get(UUID.fromString(a), "kills")));
            plugin.msg().send(sender, "topkills-header");
            for (int i = 0; i < Math.min(10, ids.size()); i++) {
                sender.sendMessage(Msg.color("&6#" + (i + 1) + " &f" + plugin.data().nameOf(ids.get(i)) + " &7- &e"
                        + get(UUID.fromString(ids.get(i)), "kills")));
            }
            return true;
        }
        OfflinePlayer target = args.length > 0 ? Util.known(args[0]) : (sender instanceof Player p ? p : null);
        if (target == null) {
            plugin.msg().send(sender, args.length > 0 ? "player-not-found" : "players-only", "player", args.length > 0 ? args[0] : "");
            return true;
        }
        UUID id = target.getUniqueId();
        plugin.msg().send(sender, "stats", "player", target.getName(), "kills", get(id, "kills"), "deaths", get(id, "deaths"),
                "kdr", kdr(id), "streak", get(id, "streak"), "best", get(id, "best-streak"));
        return true;
    }

    // ---------- sidebar ----------

    private void startBoard() {
        if (boardTask != null) boardTask.cancel();
        boardTask = null;
        if (!plugin.getConfig().getBoolean("scoreboard.enabled", false)) return;
        long every = Math.max(10, plugin.getConfig().getLong("scoreboard.update-ticks", 40));
        boardTask = Bukkit.getScheduler().runTaskTimer(plugin, () -> {
            for (Player p : Bukkit.getOnlinePlayers()) render(p);
        }, 20L, every);
    }

    private void render(Player p) {
        Scoreboard board = p.getScoreboard();
        if (board == Bukkit.getScoreboardManager().getMainScoreboard()) {
            board = Bukkit.getScoreboardManager().getNewScoreboard();
            p.setScoreboard(board);
        }
        Objective old = board.getObjective("sidebar");
        if (old != null) old.unregister();
        Objective objective = board.registerNewObjective("sidebar", Criteria.DUMMY,
                Msg.color(plugin.getConfig().getString("scoreboard.title", "&a&lStats")));
        objective.setDisplaySlot(DisplaySlot.SIDEBAR);
        List<String> lines = plugin.getConfig().getStringList("scoreboard.lines");
        Set<String> used = new HashSet<>();
        UUID id = p.getUniqueId();
        Map<String, String> values = Map.of(
                "{player}", p.getName(),
                "{kills}", String.valueOf(get(id, "kills")),
                "{deaths}", String.valueOf(get(id, "deaths")),
                "{kdr}", kdr(id),
                "{streak}", String.valueOf(get(id, "streak")),
                "{online}", String.valueOf(Bukkit.getOnlinePlayers().size()));
        int score = lines.size();
        for (String line : lines) {
            for (Map.Entry<String, String> e : values.entrySet()) line = line.replace(e.getKey(), e.getValue());
            String text = Msg.color(line);
            while (!used.add(text)) text += "§r";
            objective.getScore(text).setScore(score--);
        }
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        event.getPlayer().setScoreboard(Bukkit.getScoreboardManager().getMainScoreboard());
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (command.getName().equalsIgnoreCase("stats") && args.length == 1) return Util.players(args[0]);
        return Collections.emptyList();
    }
}
