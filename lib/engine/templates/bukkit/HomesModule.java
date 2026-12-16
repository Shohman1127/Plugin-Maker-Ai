package __PKG__;

import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.permissions.PermissionAttachmentInfo;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Consumer;

/** /sethome, /home, /delhome and /homes with permission-based limits. */
public final class HomesModule implements TabExecutor {

    private final __MAIN__ plugin;

    public HomesModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("sethome", this);
        plugin.register("home", this);
        plugin.register("delhome", this);
        plugin.register("homes", this);
    }

    private String base(Player p) {
        return DataStore.player(p.getUniqueId(), "homes");
    }

    private Set<String> homes(Player p) {
        ConfigurationSection s = plugin.data().yaml().getConfigurationSection(base(p));
        return s == null ? Collections.emptySet() : new TreeSet<>(s.getKeys(false));
    }

    private int limit(Player p) {
        int max = plugin.getConfig().getInt("homes.default-limit", 3);
        String prefix = __MAIN__.PERM + ".homes.limit.";
        for (PermissionAttachmentInfo info : p.getEffectivePermissions()) {
            if (info.getValue() && info.getPermission().startsWith(prefix)) {
                Integer n = Util.parseInt(info.getPermission().substring(prefix.length()));
                if (n != null && n > max) max = n;
            }
        }
        return max;
    }

    private Location load(Player p, String name) {
        try {
            return plugin.data().yaml().getLocation(base(p) + "." + name);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player p)) {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        String name = args.length > 0 ? args[0].toLowerCase(Locale.ROOT) : "home";
        switch (command.getName().toLowerCase(Locale.ROOT)) {
            case "sethome" -> {
                if (!name.matches("[a-z0-9_-]{1,16}")) {
                    plugin.msg().send(p, "home-invalid-name");
                    return true;
                }
                Set<String> current = homes(p);
                if (!current.contains(name) && current.size() >= limit(p)) {
                    plugin.msg().send(p, "home-limit", "limit", limit(p));
                    return true;
                }
                plugin.data().set(base(p) + "." + name, p.getLocation());
                plugin.data().save();
                plugin.msg().send(p, "home-set", "home", name);
            }
            case "home" -> {
                Location loc = load(p, name);
                if (loc == null || loc.getWorld() == null) {
                    plugin.msg().send(p, "home-not-found", "home", name);
                    return true;
                }
                long left = plugin.cooldowns().remaining("home", p.getUniqueId());
                if (left > 0 && !p.hasPermission(__MAIN__.PERM + ".bypass.cooldown")) {
                    plugin.msg().status(p, "cooldown", "time", Msg.time(left));
                    return true;
                }
                plugin.cooldowns().start("home", p.getUniqueId(), plugin.getConfig().getLong("homes.cooldown-seconds", 0));
                plugin.teleporter().teleport(p, loc, "home-teleported", "home", name);
            }
            case "delhome" -> {
                if (args.length == 0) {
                    plugin.msg().send(p, "usage", "usage", "/delhome <name>");
                    return true;
                }
                if (!homes(p).contains(name)) {
                    plugin.msg().send(p, "home-not-found", "home", name);
                    return true;
                }
                plugin.data().set(base(p) + "." + name, null);
                plugin.data().save();
                plugin.msg().send(p, "home-deleted", "home", name);
            }
            default -> list(p);
        }
        return true;
    }

    private void list(Player p) {
        Set<String> names = homes(p);
        if (names.isEmpty()) {
            plugin.msg().send(p, "home-none");
            return;
        }
        if (plugin.gui().enabled()) {
            List<ItemStack> icons = new ArrayList<>();
            List<Consumer<Player>> actions = new ArrayList<>();
            for (String name : names) {
                Location loc = load(p, name);
                icons.add(Gui.icon(Material.RED_BED, "&a" + name,
                        loc == null ? "&cWorld missing" : "&7" + Util.coords(loc), "&eClick to teleport"));
                actions.add(player -> player.performCommand("home " + name));
            }
            plugin.gui().open(p, plugin.msg().format("homes-title"), icons, actions);
            return;
        }
        plugin.msg().send(p, "home-list", "count", names.size(), "limit", limit(p), "homes", String.join(", ", names));
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (args.length == 1 && sender instanceof Player p && !command.getName().equalsIgnoreCase("homes")) {
            return Util.match(args[0], homes(p));
        }
        return Collections.emptyList();
    }
}
