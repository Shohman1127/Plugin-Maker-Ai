package __PKG__;

import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Entity;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.entity.Projectile;
import org.bukkit.entity.SmallFireball;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityShootBowEvent;
import org.bukkit.event.entity.ProjectileHitEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.util.RayTraceResult;
import org.bukkit.util.Vector;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Custom items with abilities. Every item is defined in the "items" section
 * of config.yml, so owners can add new ones without touching code.
 *
 * Triggers: right-click, hit (optionally every Nth hit) and arrow-hit (bows).
 * Abilities: dash, lightning, freeze, fire, heal, blink, blast, poison, wither,
 * launch, push, shield, speed, shadow.
 */
public final class AbilityItemsModule implements Listener {

    private final __MAIN__ plugin;
    private final NamespacedKey itemKey;
    private final NamespacedKey projectileKey;
    private final Map<UUID, Integer> hitCounter = new HashMap<>();

    public AbilityItemsModule(__MAIN__ plugin) {
        this.plugin = plugin;
        this.itemKey = new NamespacedKey(plugin, "item");
        this.projectileKey = new NamespacedKey(plugin, "projectile_item");
    }

    public void enable() {
        plugin.listen(this);
        plugin.admin().add("give", "give <player> <item> [amount]", new AdminCommand.Sub() {
            @Override
            public void run(CommandSender sender, String[] args) {
                give(sender, args);
            }

            @Override
            public List<String> tab(CommandSender sender, String[] args) {
                if (args.length == 1) return Util.players(args[0]);
                if (args.length == 2) return Util.match(args[1], ids());
                return Collections.emptyList();
            }
        });
        plugin.admin().add("items", "items", (sender, args) ->
                plugin.msg().send(sender, "items-list", "items", String.join(", ", ids())));
    }

    private Set<String> ids() {
        ConfigurationSection s = plugin.getConfig().getConfigurationSection("items");
        return s == null ? Collections.emptySet() : s.getKeys(false);
    }

    private ConfigurationSection def(String id) {
        return plugin.getConfig().getConfigurationSection("items." + id);
    }

    public ItemStack create(String id) {
        ConfigurationSection s = def(id);
        if (s == null) return null;
        Material material = Material.matchMaterial(s.getString("material", "DIAMOND_SWORD"));
        ItemStack item = new ItemStack(material == null || material.isAir() ? Material.DIAMOND_SWORD : material);
        ItemMeta meta = item.getItemMeta();
        if (meta != null) {
            meta.setDisplayName(Msg.color(s.getString("name", id)));
            List<String> lore = new ArrayList<>();
            for (String line : s.getStringList("lore")) lore.add(Msg.color(line));
            meta.setLore(lore);
            meta.setUnbreakable(s.getBoolean("unbreakable", true));
            meta.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, id);
            item.setItemMeta(meta);
        }
        return item;
    }

    private String idOf(ItemStack item) {
        if (item == null || !item.hasItemMeta()) return null;
        return item.getItemMeta().getPersistentDataContainer().get(itemKey, PersistentDataType.STRING);
    }

    private void give(CommandSender sender, String[] args) {
        if (args.length < 2) {
            plugin.msg().send(sender, "usage", "usage", "give <player> <item> [amount]");
            return;
        }
        Player target = Util.online(args[0]);
        if (target == null) {
            plugin.msg().send(sender, "player-not-found", "player", args[0]);
            return;
        }
        ItemStack item = create(args[1].toLowerCase(Locale.ROOT));
        if (item == null) {
            plugin.msg().send(sender, "item-not-found", "item", args[1]);
            return;
        }
        Integer amount = args.length > 2 ? Util.parseInt(args[2]) : Integer.valueOf(1);
        for (int i = 0; i < (amount == null ? 1 : Math.max(1, Math.min(64, amount))); i++) Util.give(target, item.clone());
        plugin.msg().send(sender, "item-given", "item", args[1], "player", target.getName());
    }

    // ---------- triggers ----------

    @EventHandler
    public void onInteract(PlayerInteractEvent event) {
        if (event.getHand() != EquipmentSlot.HAND) return;
        if (event.getAction() != Action.RIGHT_CLICK_AIR && event.getAction() != Action.RIGHT_CLICK_BLOCK) return;
        String id = idOf(event.getItem());
        if (id == null || !"right-click".equals(def(id).getString("trigger"))) return;
        if (use(event.getPlayer(), id, null, null)) event.setCancelled(true);
    }

    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onHit(EntityDamageByEntityEvent event) {
        if (!(event.getDamager() instanceof Player p) || !(event.getEntity() instanceof LivingEntity target)) return;
        String id = idOf(p.getInventory().getItemInMainHand());
        if (id == null) return;
        ConfigurationSection s = def(id);
        event.setDamage(event.getDamage() + s.getDouble("bonus-damage", 0));
        if (!"hit".equals(s.getString("trigger"))) return;
        int every = Math.max(1, s.getInt("every-hits", 1));
        int count = hitCounter.merge(p.getUniqueId(), 1, Integer::sum);
        if (count % every != 0) return;
        use(p, id, target, null);
    }

    @EventHandler(ignoreCancelled = true)
    public void onShoot(EntityShootBowEvent event) {
        String id = idOf(event.getBow());
        if (id != null && event.getProjectile() instanceof Projectile projectile) {
            projectile.getPersistentDataContainer().set(projectileKey, PersistentDataType.STRING, id);
        }
    }

    @EventHandler
    public void onProjectileHit(ProjectileHitEvent event) {
        Projectile projectile = event.getEntity();
        String id = projectile.getPersistentDataContainer().get(projectileKey, PersistentDataType.STRING);
        if (id == null || def(id) == null || !(projectile.getShooter() instanceof Player p)) return;
        LivingEntity target = event.getHitEntity() instanceof LivingEntity le ? le : null;
        use(p, id, target, projectile.getLocation());
    }

    // ---------- abilities ----------

    private boolean use(Player p, String id, LivingEntity target, Location at) {
        ConfigurationSection s = def(id);
        if (s == null) return false;
        String key = "item:" + id;
        long left = plugin.cooldowns().remaining(key, p.getUniqueId());
        if (left > 0) {
            plugin.msg().status(p, "ability-cooldown", "item", Msg.color(s.getString("name", id)), "time", Msg.time(left));
            return true;
        }
        double power = s.getDouble("power", 1.0);
        int seconds = s.getInt("duration-seconds", 4);
        int radius = s.getInt("radius", 5);
        World world = p.getWorld();
        Location aim = at != null ? at : target != null ? target.getLocation() : aimed(p, s.getInt("range", 20));

        switch (s.getString("ability", "dash").toLowerCase(Locale.ROOT)) {
            case "dash" -> {
                Vector v = p.getLocation().getDirection().normalize().multiply(1.6 * power);
                v.setY(Math.max(0.35, v.getY()));
                p.setVelocity(v);
                plugin.msg().particles(p.getLocation(), Particle.CLOUD, 25);
                plugin.msg().sound(p, Sound.ENTITY_ENDER_DRAGON_FLAP);
            }
            case "lightning" -> {
                world.strikeLightning(aim);
                if (power > 1 && target != null) target.damage(2 * power, p);
            }
            case "freeze" -> {
                for (LivingEntity e : around(p, target, radius)) {
                    Util.addEffect(e, "slowness", seconds * 20, 3);
                    e.setFreezeTicks(Math.max(e.getFreezeTicks(), seconds * 20 + 140));
                    plugin.msg().particles(e.getLocation().add(0, 1, 0), Particle.SNOWFLAKE, 30);
                }
                plugin.msg().sound(p, Sound.BLOCK_GLASS_BREAK);
            }
            case "fire" -> {
                if (target != null) {
                    target.setFireTicks(seconds * 20);
                    plugin.msg().particles(target.getLocation().add(0, 1, 0), Particle.FLAME, 25);
                } else {
                    p.launchProjectile(SmallFireball.class);
                }
                plugin.msg().sound(p, Sound.ENTITY_BLAZE_SHOOT);
            }
            case "heal" -> {
                p.setHealth(Math.min(Util.maxHealth(p), p.getHealth() + 2 * power));
                plugin.msg().particles(p.getLocation().add(0, 1, 0), Particle.HEART, 6);
                plugin.msg().sound(p, Sound.ENTITY_PLAYER_LEVELUP);
            }
            case "blink" -> {
                Location dest = aim.clone();
                dest.setYaw(p.getLocation().getYaw());
                dest.setPitch(p.getLocation().getPitch());
                plugin.msg().particles(p.getLocation().add(0, 1, 0), Particle.PORTAL, 40);
                p.teleport(dest);
                p.setFallDistance(0f);
                plugin.msg().particles(dest.clone().add(0, 1, 0), Particle.PORTAL, 40);
                plugin.msg().sound(p, Sound.ENTITY_ENDERMAN_TELEPORT);
            }
            case "blast" -> world.createExplosion(aim, (float) (2.5 * power), false, false, p);
            case "poison", "wither" -> {
                for (LivingEntity e : around(p, target, radius)) {
                    Util.addEffect(e, s.getString("ability").toLowerCase(Locale.ROOT), seconds * 20, (int) Math.max(0, power - 1));
                }
                plugin.msg().sound(p, Sound.ENTITY_WITCH_THROW);
            }
            case "launch" -> {
                for (LivingEntity e : around(p, target, radius)) e.setVelocity(new Vector(0, 1.1 * power, 0));
                plugin.msg().particles(aim, Particle.CLOUD, 30);
                plugin.msg().sound(p, Sound.ENTITY_GENERIC_EXPLODE);
            }
            case "push" -> {
                for (LivingEntity e : around(p, target, radius)) {
                    Vector away = e.getLocation().toVector().subtract(p.getLocation().toVector());
                    if (away.lengthSquared() < 0.01) away = p.getLocation().getDirection();
                    e.setVelocity(away.normalize().multiply(1.5 * power).setY(0.45));
                }
                plugin.msg().particles(p.getLocation().add(0, 1, 0), Particle.CLOUD, 40);
                plugin.msg().sound(p, Sound.ENTITY_ENDER_DRAGON_FLAP);
            }
            case "shield" -> {
                Util.addEffect(p, "resistance", seconds * 20, (int) Math.max(0, power));
                Util.addEffect(p, "absorption", seconds * 20, 1);
                plugin.msg().sound(p, Sound.ITEM_ARMOR_EQUIP_NETHERITE);
            }
            case "speed" -> {
                Util.addEffect(p, "speed", seconds * 20, (int) Math.max(0, power));
                plugin.msg().particles(p.getLocation(), Particle.CLOUD, 15);
            }
            case "shadow" -> {
                Util.addEffect(p, "invisibility", seconds * 20, 0);
                plugin.msg().particles(p.getLocation().add(0, 1, 0), Particle.SQUID_INK, 30);
            }
            default -> {
                plugin.getLogger().warning("Item " + id + " has an unknown ability: " + s.getString("ability"));
                return false;
            }
        }
        plugin.cooldowns().start(key, p.getUniqueId(), s.getLong("cooldown-seconds", 10));
        if (s.getBoolean("announce", true)) {
            plugin.msg().status(p, "ability-used", "item", Msg.color(s.getString("name", id)));
        }
        return true;
    }

    private Location aimed(Player p, int range) {
        Block block = p.getTargetBlockExact(range);
        if (block != null) return block.getLocation().add(0.5, 1, 0.5);
        return p.getEyeLocation().add(p.getLocation().getDirection().multiply(range));
    }

    /** The hit target if there is one, otherwise living entities around the player. */
    private List<LivingEntity> around(Player p, LivingEntity target, int radius) {
        List<LivingEntity> out = new ArrayList<>();
        if (target != null) {
            out.add(target);
            return out;
        }
        RayTraceResult ray = p.getWorld().rayTraceEntities(p.getEyeLocation(), p.getLocation().getDirection(), 6,
                e -> e != p && e instanceof LivingEntity);
        for (Entity e : p.getNearbyEntities(radius, radius, radius)) {
            if (e instanceof LivingEntity le && e != p) out.add(le);
        }
        if (out.isEmpty() && ray != null && ray.getHitEntity() instanceof LivingEntity le) out.add(le);
        return out;
    }
}
