package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Sound;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;

import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** /tpa, /tpahere, /tpaccept and /tpdeny. */
public final class TpaModule implements TabExecutor {

    private record Request(UUID from, boolean here, long expires) {
    }

    private final __MAIN__ plugin;
    private final Map<UUID, Request> requests = new HashMap<>();

    public TpaModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        for (String c : List.of("tpa", "tpahere", "tpaccept", "tpdeny")) plugin.register(c, this);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player p)) {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        String name = command.getName().toLowerCase(Locale.ROOT);
        if (name.equals("tpa") || name.equals("tpahere")) {
            if (args.length == 0) {
                plugin.msg().send(p, "usage", "usage", "/" + name + " <player>");
                return true;
            }
            Player target = Util.online(args[0]);
            if (target == null || target == p) {
                plugin.msg().send(p, "player-not-found", "player", args[0]);
                return true;
            }
            long left = plugin.cooldowns().remaining("tpa", p.getUniqueId());
            if (left > 0 && !p.hasPermission(__MAIN__.PERM + ".bypass.cooldown")) {
                plugin.msg().status(p, "cooldown", "time", Msg.time(left));
                return true;
            }
            plugin.cooldowns().start("tpa", p.getUniqueId(), plugin.getConfig().getLong("tpa.cooldown-seconds", 10));
            int timeout = plugin.getConfig().getInt("tpa.timeout-seconds", 60);
            boolean here = name.equals("tpahere");
            requests.put(target.getUniqueId(), new Request(p.getUniqueId(), here, System.currentTimeMillis() + timeout * 1000L));
            plugin.msg().send(p, "tpa-sent", "player", target.getName());
            plugin.msg().send(target, here ? "tpahere-received" : "tpa-received", "player", p.getName(), "time", timeout);
            plugin.msg().sound(target, Sound.BLOCK_NOTE_BLOCK_PLING);
            return true;
        }
        Request request = requests.remove(p.getUniqueId());
        if (request == null || request.expires() < System.currentTimeMillis()) {
            plugin.msg().send(p, "tpa-none");
            return true;
        }
        Player from = Bukkit.getPlayer(request.from());
        if (from == null) {
            plugin.msg().send(p, "tpa-none");
            return true;
        }
        if (name.equals("tpdeny")) {
            plugin.msg().send(p, "tpa-denied");
            plugin.msg().send(from, "tpa-denied-other", "player", p.getName());
            return true;
        }
        plugin.msg().send(from, "tpa-accepted", "player", p.getName());
        if (request.here()) {
            plugin.teleporter().teleport(p, from.getLocation(), "tpa-teleported", "player", from.getName());
        } else {
            plugin.teleporter().teleport(from, p.getLocation(), "tpa-teleported", "player", p.getName());
        }
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        String name = command.getName().toLowerCase(Locale.ROOT);
        if (args.length == 1 && (name.equals("tpa") || name.equals("tpahere"))) return Util.players(args[0]);
        return Collections.emptyList();
    }
}
