package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.OfflinePlayer;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.SkullMeta;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;

/** /bounty <player> <amount> pays in items (diamonds by default); the killer collects. */
public final class BountyModule implements TabExecutor, Listener {

    private final __MAIN__ plugin;

    public BountyModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("bounty", this);
        plugin.register("bounties", this);
        plugin.listen(this);
    }

    private Material currency() {
        Material m = Material.matchMaterial(plugin.getConfig().getString("bounties.currency-item", "DIAMOND"));
        return m == null ? Material.DIAMOND : m;
    }

    private int bounty(UUID id) {
        return plugin.data().yaml().getInt("bounties." + id, 0);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (command.getName().equalsIgnoreCase("bounties") || args.length == 0) {
            list(sender);
            return true;
        }
        if (!(sender instanceof Player p)) {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        if (args.length < 2) {
            plugin.msg().send(p, "usage", "usage", "/bounty <player> <amount>");
            return true;
        }
        OfflinePlayer target = Util.known(args[0]);
        Integer amount = Util.parseInt(args[1]);
        if (target == null || target.getUniqueId().equals(p.getUniqueId())) {
            plugin.msg().send(p, "player-not-found", "player", args[0]);
            return true;
        }
        if (amount == null || amount < plugin.getConfig().getInt("bounties.minimum", 1)) {
            plugin.msg().send(p, "bounty-too-small", "min", plugin.getConfig().getInt("bounties.minimum", 1));
            return true;
        }
        ItemStack cost = new ItemStack(currency(), amount);
        if (!p.getInventory().containsAtLeast(new ItemStack(currency()), amount)) {
            plugin.msg().send(p, "bounty-cannot-afford", "amount", amount, "item", currency().name().toLowerCase().replace('_', ' '));
            return true;
        }
        p.getInventory().removeItem(cost);
        int total = bounty(target.getUniqueId()) + amount;
        plugin.data().set("bounties." + target.getUniqueId(), total);
        plugin.data().save();
        plugin.msg().broadcast("bounty-placed", "player", p.getName(), "target", target.getName(), "amount", amount, "total", total);
        return true;
    }

    private void list(CommandSender sender) {
        ConfigurationSection s = plugin.data().yaml().getConfigurationSection("bounties");
        List<String> ids = s == null ? new ArrayList<>() : new ArrayList<>(s.getKeys(false));
        ids.removeIf(id -> bounty(UUID.fromString(id)) <= 0);
        ids.sort((a, b) -> Integer.compare(bounty(UUID.fromString(b)), bounty(UUID.fromString(a))));
        if (ids.isEmpty()) {
            plugin.msg().send(sender, "bounty-none");
            return;
        }
        List<String> top = ids.subList(0, Math.min(ids.size(), 27));
        if (sender instanceof Player p && plugin.gui().enabled()) {
            List<ItemStack> icons = new ArrayList<>();
            List<Consumer<Player>> actions = new ArrayList<>();
            for (String id : top) {
                ItemStack head = Gui.icon(Material.PLAYER_HEAD, "&c" + plugin.data().nameOf(id), "&e" + bounty(UUID.fromString(id)) + " " + currency().name().toLowerCase());
                if (head.getItemMeta() instanceof SkullMeta meta) {
                    meta.setOwningPlayer(Bukkit.getOfflinePlayer(UUID.fromString(id)));
                    head.setItemMeta(meta);
                }
                icons.add(head);
                actions.add(null);
            }
            plugin.gui().open(p, plugin.msg().format("bounties-title"), icons, actions);
            return;
        }
        plugin.msg().send(sender, "bounty-header");
        for (int i = 0; i < Math.min(10, top.size()); i++) {
            sender.sendMessage(Msg.color("&c#" + (i + 1) + " &f" + plugin.data().nameOf(top.get(i)) + " &7- &e" + bounty(UUID.fromString(top.get(i)))));
        }
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        Player victim = event.getEntity();
        Player killer = victim.getKiller();
        int amount = bounty(victim.getUniqueId());
        if (killer == null || killer == victim || amount <= 0) return;
        plugin.data().set("bounties." + victim.getUniqueId(), null);
        plugin.data().save();
        int left = amount;
        while (left > 0) {
            int stack = Math.min(left, currency().getMaxStackSize());
            Util.give(killer, new ItemStack(currency(), stack));
            left -= stack;
        }
        plugin.msg().broadcast("bounty-claimed", "player", killer.getName(), "target", victim.getName(), "amount", amount);
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (command.getName().equalsIgnoreCase("bounty") && args.length == 1) return Util.players(args[0]);
        return Collections.emptyList();
    }
}
