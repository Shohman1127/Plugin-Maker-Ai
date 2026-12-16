package __PKG__;

import org.bukkit.Material;
import org.bukkit.OfflinePlayer;
import org.bukkit.Sound;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.EntityDeathEvent;
import org.bukkit.inventory.ItemStack;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

/** Coins: /balance, /pay, /baltop, /eco, and rewards for killing mobs. */
public final class EconomyModule implements TabExecutor, Listener {

    private final __MAIN__ plugin;

    public EconomyModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        for (String c : List.of("balance", "pay", "baltop", "eco")) plugin.register(c, this);
        plugin.listen(this);
    }

    public double balance(UUID id) {
        return plugin.data().yaml().getDouble(DataStore.player(id, "balance"),
                plugin.getConfig().getDouble("economy.starting-balance", 100));
    }

    public void setBalance(UUID id, double amount) {
        plugin.data().set(DataStore.player(id, "balance"), Math.max(0, Math.floor(amount * 100) / 100));
    }

    private String fmt(double amount) {
        return plugin.getConfig().getString("economy.currency-symbol", "$") + Util.money(amount);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        switch (command.getName().toLowerCase(Locale.ROOT)) {
            case "balance" -> {
                OfflinePlayer target = args.length > 0 ? Util.known(args[0]) : (sender instanceof Player p ? p : null);
                if (target == null) {
                    plugin.msg().send(sender, args.length > 0 ? "player-not-found" : "players-only", "player", args.length > 0 ? args[0] : "");
                    return true;
                }
                plugin.msg().send(sender, "balance", "player", target.getName(), "balance", fmt(balance(target.getUniqueId())));
            }
            case "pay" -> {
                if (!(sender instanceof Player p)) {
                    plugin.msg().send(sender, "players-only");
                    return true;
                }
                if (args.length < 2) {
                    plugin.msg().send(p, "usage", "usage", "/pay <player> <amount>");
                    return true;
                }
                Player target = Util.online(args[0]);
                Double amount = Util.parseAmount(args[1]);
                if (target == null || target == p) {
                    plugin.msg().send(p, "player-not-found", "player", args[0]);
                    return true;
                }
                if (amount == null || amount < plugin.getConfig().getDouble("economy.min-payment", 1)) {
                    plugin.msg().send(p, "invalid-number");
                    return true;
                }
                if (balance(p.getUniqueId()) < amount) {
                    plugin.msg().send(p, "not-enough-money", "balance", fmt(balance(p.getUniqueId())));
                    return true;
                }
                setBalance(p.getUniqueId(), balance(p.getUniqueId()) - amount);
                setBalance(target.getUniqueId(), balance(target.getUniqueId()) + amount);
                plugin.data().save();
                plugin.msg().send(p, "paid", "player", target.getName(), "amount", fmt(amount));
                plugin.msg().send(target, "received-payment", "player", p.getName(), "amount", fmt(amount));
                plugin.msg().sound(target, Sound.ENTITY_EXPERIENCE_ORB_PICKUP);
            }
            case "baltop" -> top(sender);
            default -> admin(sender, args);
        }
        return true;
    }

    private void top(CommandSender sender) {
        List<Map.Entry<String, Double>> rows = new ArrayList<>();
        for (String id : plugin.data().playerIds()) {
            rows.add(Map.entry(id, balance(UUID.fromString(id))));
        }
        rows.sort((a, b) -> Double.compare(b.getValue(), a.getValue()));
        List<Map.Entry<String, Double>> top = rows.subList(0, Math.min(10, rows.size()));
        if (sender instanceof Player p && plugin.gui().enabled()) {
            List<ItemStack> icons = new ArrayList<>();
            List<Consumer<Player>> actions = new ArrayList<>();
            for (int i = 0; i < top.size(); i++) {
                icons.add(Gui.icon(Material.GOLD_INGOT, "&6#" + (i + 1) + " &f" + plugin.data().nameOf(top.get(i).getKey()), "&e" + fmt(top.get(i).getValue())));
                actions.add(null);
            }
            plugin.gui().open(p, plugin.msg().format("baltop-title"), icons, actions);
            return;
        }
        plugin.msg().send(sender, "baltop-header");
        for (int i = 0; i < top.size(); i++) {
            sender.sendMessage(Msg.color("&6#" + (i + 1) + " &f" + plugin.data().nameOf(top.get(i).getKey()) + " &7- &e" + fmt(top.get(i).getValue())));
        }
    }

    private void admin(CommandSender sender, String[] args) {
        if (args.length < 3) {
            plugin.msg().send(sender, "usage", "usage", "/eco <give|take|set> <player> <amount>");
            return;
        }
        OfflinePlayer target = Util.known(args[1]);
        Double amount = Util.parseAmount(args[2]);
        if (target == null) {
            plugin.msg().send(sender, "player-not-found", "player", args[1]);
            return;
        }
        if (amount == null && !args[2].equals("0")) {
            plugin.msg().send(sender, "invalid-number");
            return;
        }
        double value = amount == null ? 0 : amount;
        UUID id = target.getUniqueId();
        switch (args[0].toLowerCase(Locale.ROOT)) {
            case "give" -> setBalance(id, balance(id) + value);
            case "take" -> setBalance(id, balance(id) - value);
            case "set" -> setBalance(id, value);
            default -> {
                plugin.msg().send(sender, "usage", "usage", "/eco <give|take|set> <player> <amount>");
                return;
            }
        }
        plugin.data().save();
        plugin.msg().send(sender, "balance", "player", target.getName(), "balance", fmt(balance(id)));
    }

    @EventHandler
    public void onKill(EntityDeathEvent event) {
        LivingEntity entity = event.getEntity();
        Player killer = entity.getKiller();
        if (killer == null) return;
        String path = entity instanceof Player ? "economy.player-kill-reward" : "economy.mob-rewards." + entity.getType().name();
        double reward = plugin.getConfig().getDouble(path,
                entity instanceof Player ? 0 : plugin.getConfig().getDouble("economy.default-mob-reward", 2));
        if (reward <= 0) return;
        setBalance(killer.getUniqueId(), balance(killer.getUniqueId()) + reward);
        plugin.msg().status(killer, "money-earned", "amount", fmt(reward));
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        String name = command.getName().toLowerCase(Locale.ROOT);
        if (name.equals("eco")) {
            if (args.length == 1) return Util.match(args[0], List.of("give", "take", "set"));
            if (args.length == 2) return Util.players(args[1]);
        }
        if ((name.equals("pay") || name.equals("balance")) && args.length == 1) return Util.players(args[0]);
        return Collections.emptyList();
    }
}
