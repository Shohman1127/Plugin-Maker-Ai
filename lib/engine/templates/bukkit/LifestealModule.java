package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.OfflinePlayer;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.AsyncPlayerPreLoginEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.persistence.PersistentDataType;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lifesteal: killing a player steals a heart. Hearts can be withdrawn as items,
 * and players who drop below the minimum are eliminated for a while.
 */
public final class LifestealModule implements TabExecutor, Listener {

    private final __MAIN__ plugin;
    private final NamespacedKey heartKey;
    private final Map<UUID, Long> bans = new ConcurrentHashMap<>();

    public LifestealModule(__MAIN__ plugin) {
        this.plugin = plugin;
        this.heartKey = new NamespacedKey(plugin, "heart");
    }

    public void enable() {
        plugin.register("withdraw", this);
        plugin.register("hearts", this);
        plugin.register("lifesteal", this);
        plugin.listen(this);
        var section = plugin.data().yaml().getConfigurationSection("lifesteal-bans");
        if (section != null) {
            for (String id : section.getKeys(false)) bans.put(UUID.fromString(id), section.getLong(id));
        }
        for (Player p : Bukkit.getOnlinePlayers()) apply(p);
    }

    private int start() { return plugin.getConfig().getInt("lifesteal.start-hearts", 10); }
    private int max() { return plugin.getConfig().getInt("lifesteal.max-hearts", 20); }
    private int min() { return plugin.getConfig().getInt("lifesteal.min-hearts", 1); }

    public int hearts(UUID id) {
        return plugin.data().yaml().getInt(DataStore.player(id, "hearts"), start());
    }

    private void setHearts(UUID id, int hearts) {
        plugin.data().set(DataStore.player(id, "hearts"), hearts);
        Player online = Bukkit.getPlayer(id);
        if (online != null) apply(online);
    }

    private void apply(Player p) {
        Util.setBaseMaxHealth(p, hearts(p.getUniqueId()) * 2.0);
    }

    public ItemStack heartItem(int amount) {
        ItemStack item = new ItemStack(Material.NETHER_STAR, amount);
        ItemMeta meta = item.getItemMeta();
        if (meta != null) {
            meta.setDisplayName(plugin.msg().format("heart-item-name"));
            meta.setLore(List.of(plugin.msg().format("heart-item-lore")));
            meta.getPersistentDataContainer().set(heartKey, PersistentDataType.BYTE, (byte) 1);
            item.setItemMeta(meta);
        }
        return item;
    }

    private boolean isHeart(ItemStack item) {
        return item != null && item.hasItemMeta()
                && item.getItemMeta().getPersistentDataContainer().has(heartKey, PersistentDataType.BYTE);
    }

    @EventHandler
    public void onPreLogin(AsyncPlayerPreLoginEvent event) {
        Long until = bans.get(event.getUniqueId());
        if (until == null) return;
        if (until > System.currentTimeMillis()) {
            long left = (until - System.currentTimeMillis()) / 1000;
            event.disallow(AsyncPlayerPreLoginEvent.Result.KICK_BANNED, plugin.msg().format("eliminated-kick", "time", Msg.time(left)));
        } else {
            bans.remove(event.getUniqueId());
        }
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        Player p = event.getPlayer();
        if (plugin.data().yaml().contains("lifesteal-bans." + p.getUniqueId())) {
            plugin.data().set("lifesteal-bans." + p.getUniqueId(), null);
            plugin.data().set(DataStore.player(p.getUniqueId(), "hearts"), start());
        }
        apply(p);
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        Player victim = event.getEntity();
        Player killer = victim.getKiller();
        boolean byPlayer = killer != null && killer != victim;
        if (!byPlayer && !plugin.getConfig().getBoolean("lifesteal.lose-heart-on-natural-death", false)) return;

        int victimHearts = hearts(victim.getUniqueId()) - 1;
        if (byPlayer) {
            int killerHearts = hearts(killer.getUniqueId());
            if (killerHearts < max()) {
                setHearts(killer.getUniqueId(), killerHearts + 1);
                plugin.msg().send(killer, "heart-gained", "player", victim.getName(), "hearts", killerHearts + 1);
            } else {
                Util.give(killer, heartItem(1));
                plugin.msg().send(killer, "heart-max-item");
            }
            plugin.msg().sound(killer, Sound.ENTITY_PLAYER_LEVELUP);
        }
        if (victimHearts < min()) {
            eliminate(victim);
            return;
        }
        setHearts(victim.getUniqueId(), victimHearts);
        plugin.msg().send(victim, "heart-lost", "hearts", victimHearts);
    }

    private void eliminate(Player victim) {
        int minutes = plugin.getConfig().getInt("lifesteal.elimination-ban-minutes", 1440);
        plugin.msg().broadcast("eliminated-broadcast", "player", victim.getName());
        if (minutes <= 0) {
            setHearts(victim.getUniqueId(), start());
            return;
        }
        long until = System.currentTimeMillis() + minutes * 60_000L;
        bans.put(victim.getUniqueId(), until);
        plugin.data().set("lifesteal-bans." + victim.getUniqueId(), until);
        plugin.data().save();
        Bukkit.getScheduler().runTask(plugin, () -> {
            if (victim.isOnline()) victim.kickPlayer(plugin.msg().format("eliminated-kick", "time", Msg.time(minutes * 60L)));
        });
    }

    @EventHandler
    public void onUse(PlayerInteractEvent event) {
        if (event.getHand() != EquipmentSlot.HAND) return;
        if (event.getAction() != Action.RIGHT_CLICK_AIR && event.getAction() != Action.RIGHT_CLICK_BLOCK) return;
        ItemStack item = event.getItem();
        if (!isHeart(item)) return;
        event.setCancelled(true);
        Player p = event.getPlayer();
        int hearts = hearts(p.getUniqueId());
        if (hearts >= max()) {
            plugin.msg().send(p, "heart-at-max", "max", max());
            return;
        }
        item.setAmount(item.getAmount() - 1);
        setHearts(p.getUniqueId(), hearts + 1);
        plugin.msg().sound(p, Sound.ITEM_TOTEM_USE);
        plugin.msg().particles(p.getLocation().add(0, 1, 0), Particle.HEART, 12);
        plugin.msg().send(p, "heart-redeemed", "hearts", hearts + 1);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        switch (command.getName().toLowerCase(Locale.ROOT)) {
            case "withdraw" -> {
                if (!(sender instanceof Player p)) {
                    plugin.msg().send(sender, "players-only");
                    return true;
                }
                Integer amount = args.length > 0 ? Util.parseInt(args[0]) : Integer.valueOf(1);
                if (amount == null || amount < 1) {
                    plugin.msg().send(p, "invalid-number");
                    return true;
                }
                int hearts = hearts(p.getUniqueId());
                if (hearts - amount < min()) {
                    plugin.msg().send(p, "withdraw-too-many", "min", min());
                    return true;
                }
                setHearts(p.getUniqueId(), hearts - amount);
                Util.give(p, heartItem(amount));
                plugin.msg().send(p, "withdrawn", "amount", amount, "hearts", hearts - amount);
            }
            case "hearts" -> {
                OfflinePlayer target = args.length > 0 ? Util.known(args[0]) : (sender instanceof Player p ? p : null);
                if (target == null) {
                    plugin.msg().send(sender, args.length > 0 ? "player-not-found" : "players-only", "player", args.length > 0 ? args[0] : "");
                    return true;
                }
                plugin.msg().send(sender, "hearts-info", "player", target.getName(), "hearts", hearts(target.getUniqueId()), "max", max());
            }
            default -> admin(sender, args);
        }
        return true;
    }

    private void admin(CommandSender sender, String[] args) {
        if (!sender.hasPermission(__MAIN__.PERM + ".admin")) {
            plugin.msg().send(sender, "no-permission");
            return;
        }
        if (args.length < 2) {
            plugin.msg().send(sender, "usage", "usage", "/lifesteal <sethearts|addhearts|reset|revive|giveheart> <player> [amount]");
            return;
        }
        OfflinePlayer target = Util.known(args[1]);
        if (target == null) {
            plugin.msg().send(sender, "player-not-found", "player", args[1]);
            return;
        }
        UUID id = target.getUniqueId();
        Integer amount = args.length > 2 ? Util.parseInt(args[2]) : Integer.valueOf(1);
        if (amount == null) {
            plugin.msg().send(sender, "invalid-number");
            return;
        }
        switch (args[0].toLowerCase(Locale.ROOT)) {
            case "sethearts" -> setHearts(id, Math.max(min(), Math.min(max(), amount)));
            case "addhearts" -> setHearts(id, Math.max(min(), Math.min(max(), hearts(id) + amount)));
            case "reset" -> setHearts(id, start());
            case "revive" -> {
                bans.remove(id);
                plugin.data().set("lifesteal-bans." + id, null);
                setHearts(id, start());
            }
            case "giveheart" -> {
                Player online = target.getPlayer();
                if (online == null) {
                    plugin.msg().send(sender, "player-not-found", "player", args[1]);
                    return;
                }
                Util.give(online, heartItem(Math.max(1, amount)));
            }
            default -> {
                plugin.msg().send(sender, "usage", "usage", "/lifesteal <sethearts|addhearts|reset|revive|giveheart> <player> [amount]");
                return;
            }
        }
        plugin.data().save();
        plugin.msg().send(sender, "hearts-updated", "player", target.getName(), "hearts", hearts(id));
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        String name = command.getName().toLowerCase(Locale.ROOT);
        if (name.equals("hearts") && args.length == 1) return Util.players(args[0]);
        if (name.equals("lifesteal") && sender.hasPermission(__MAIN__.PERM + ".admin")) {
            if (args.length == 1) return Util.match(args[0], List.of("sethearts", "addhearts", "reset", "revive", "giveheart"));
            if (args.length == 2) return Util.players(args[1]);
        }
        if (name.equals("withdraw") && args.length == 1) return new ArrayList<>(List.of("1", "2", "5"));
        return Collections.emptyList();
    }
}
