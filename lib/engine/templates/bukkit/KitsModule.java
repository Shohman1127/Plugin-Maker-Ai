package __PKG__;

import org.bukkit.Material;
import org.bukkit.Sound;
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

/** /kit <name> and /kits. Kits and their cooldowns live in config.yml. */
public final class KitsModule implements TabExecutor {

    private final __MAIN__ plugin;

    public KitsModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("kit", this);
        plugin.register("kits", this);
    }

    private ConfigurationSection kits() {
        return plugin.getConfig().getConfigurationSection("kits");
    }

    private Set<String> names() {
        ConfigurationSection s = kits();
        return s == null ? Collections.emptySet() : new TreeSet<>(s.getKeys(false));
    }

    private boolean allowed(Player p, String kit) {
        return !plugin.getConfig().getBoolean("kits." + kit + ".permission", false)
                || p.hasPermission(__MAIN__.PERM + ".kit." + kit);
    }

    private List<ItemStack> items(String kit) {
        List<ItemStack> out = new ArrayList<>();
        for (String entry : plugin.getConfig().getStringList("kits." + kit + ".items")) {
            String[] parts = entry.split(":");
            Material m = Material.matchMaterial(parts[0].trim());
            if (m == null || m.isAir()) {
                plugin.getLogger().warning("Kit " + kit + ": unknown item " + parts[0]);
                continue;
            }
            Integer amount = parts.length > 1 ? Util.parseInt(parts[1].trim()) : Integer.valueOf(1);
            out.add(new ItemStack(m, amount == null ? 1 : Math.max(1, amount)));
        }
        return out;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player p)) {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        if (command.getName().equalsIgnoreCase("kits") || args.length == 0) {
            list(p);
            return true;
        }
        String kit = args[0].toLowerCase(Locale.ROOT);
        if (!names().contains(kit)) {
            plugin.msg().send(p, "kit-not-found", "kit", kit);
            return true;
        }
        if (!allowed(p, kit)) {
            plugin.msg().send(p, "no-permission");
            return true;
        }
        String path = DataStore.player(p.getUniqueId(), "kits." + kit);
        long cooldown = plugin.getConfig().getLong("kits." + kit + ".cooldown-seconds", 86400);
        long last = plugin.data().yaml().getLong(path, 0);
        long left = (last + cooldown * 1000L - System.currentTimeMillis() + 999) / 1000;
        if (left > 0 && !p.hasPermission(__MAIN__.PERM + ".bypass.cooldown")) {
            plugin.msg().status(p, "cooldown", "time", Msg.time(left));
            return true;
        }
        for (ItemStack item : items(kit)) Util.give(p, item);
        plugin.data().set(path, System.currentTimeMillis());
        plugin.msg().sound(p, Sound.ENTITY_ITEM_PICKUP);
        plugin.msg().send(p, "kit-received", "kit", kit);
        return true;
    }

    private void list(Player p) {
        List<String> visible = new ArrayList<>();
        for (String n : names()) if (allowed(p, n)) visible.add(n);
        if (visible.isEmpty()) {
            plugin.msg().send(p, "kit-none");
            return;
        }
        if (plugin.gui().enabled()) {
            List<ItemStack> icons = new ArrayList<>();
            List<Consumer<Player>> actions = new ArrayList<>();
            for (String n : visible) {
                List<ItemStack> contents = items(n);
                Material icon = contents.isEmpty() ? Material.CHEST : contents.get(0).getType();
                icons.add(Gui.icon(icon, "&6" + n, "&7" + contents.size() + " items", "&eClick to claim"));
                actions.add(player -> player.performCommand("kit " + n));
            }
            plugin.gui().open(p, plugin.msg().format("kits-title"), icons, actions);
            return;
        }
        plugin.msg().send(p, "kit-list", "kits", String.join(", ", visible));
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (args.length == 1 && command.getName().equalsIgnoreCase("kit")) return Util.match(args[0], names());
        return Collections.emptyList();
    }
}
