package __PKG__;

import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Consumer;

/** Server warps: /warp, /warps, /setwarp and /delwarp. */
public final class WarpsModule implements TabExecutor {

    private final __MAIN__ plugin;

    public WarpsModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        for (String c : List.of("warp", "warps", "setwarp", "delwarp")) plugin.register(c, this);
    }

    private Set<String> names() {
        ConfigurationSection s = plugin.data().yaml().getConfigurationSection("warps");
        return s == null ? Collections.emptySet() : new TreeSet<>(s.getKeys(false));
    }

    private Location load(String name) {
        try {
            return plugin.data().yaml().getLocation("warps." + name);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private boolean canUse(Player p, String name) {
        return !plugin.getConfig().getBoolean("warps.per-warp-permission", false)
                || p.hasPermission(__MAIN__.PERM + ".warp." + name);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player p)) {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        String cmd = command.getName().toLowerCase(Locale.ROOT);
        if (cmd.equals("warps") || (cmd.equals("warp") && args.length == 0)) {
            list(p);
            return true;
        }
        if (args.length == 0) {
            plugin.msg().send(p, "usage", "usage", "/" + cmd + " <name>");
            return true;
        }
        String name = args[0].toLowerCase(Locale.ROOT);
        switch (cmd) {
            case "setwarp" -> {
                if (!name.matches("[a-z0-9_-]{1,24}")) {
                    plugin.msg().send(p, "warp-invalid-name");
                    return true;
                }
                plugin.data().set("warps." + name, p.getLocation());
                plugin.data().save();
                plugin.msg().send(p, "warp-set", "warp", name);
            }
            case "delwarp" -> {
                if (!names().contains(name)) {
                    plugin.msg().send(p, "warp-not-found", "warp", name);
                    return true;
                }
                plugin.data().set("warps." + name, null);
                plugin.data().save();
                plugin.msg().send(p, "warp-deleted", "warp", name);
            }
            default -> {
                Location loc = load(name);
                if (loc == null || loc.getWorld() == null) {
                    plugin.msg().send(p, "warp-not-found", "warp", name);
                    return true;
                }
                if (!canUse(p, name)) {
                    plugin.msg().send(p, "no-permission");
                    return true;
                }
                plugin.teleporter().teleport(p, loc, "warp-teleported", "warp", name);
            }
        }
        return true;
    }

    private void list(Player p) {
        List<String> visible = new ArrayList<>();
        for (String n : names()) if (canUse(p, n)) visible.add(n);
        if (visible.isEmpty()) {
            plugin.msg().send(p, "warp-none");
            return;
        }
        if (plugin.gui().enabled()) {
            List<ItemStack> icons = new ArrayList<>();
            List<Consumer<Player>> actions = new ArrayList<>();
            for (String n : visible) {
                icons.add(Gui.icon(Material.ENDER_PEARL, "&b" + n, "&eClick to warp"));
                actions.add(player -> player.performCommand("warp " + n));
            }
            plugin.gui().open(p, plugin.msg().format("warps-title"), icons, actions);
            return;
        }
        plugin.msg().send(p, "warp-list", "warps", String.join(", ", visible));
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        String cmd = command.getName().toLowerCase(Locale.ROOT);
        if (args.length == 1 && (cmd.equals("warp") || cmd.equals("delwarp"))) return Util.match(args[0], names());
        return Collections.emptyList();
    }
}
