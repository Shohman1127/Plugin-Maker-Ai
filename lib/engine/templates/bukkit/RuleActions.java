package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.Registry;
import org.bukkit.Sound;
import org.bukkit.World;
import org.bukkit.attribute.Attribute;
import org.bukkit.attribute.AttributeInstance;
import org.bukkit.block.Block;
import org.bukkit.entity.Animals;
import org.bukkit.entity.Boss;
import org.bukkit.entity.Entity;
import org.bukkit.entity.EntityType;
import org.bukkit.entity.Ghast;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Monster;
import org.bukkit.entity.Phantom;
import org.bukkit.entity.Player;
import org.bukkit.entity.Shulker;
import org.bukkit.entity.Slime;
import org.bukkit.inventory.ItemStack;
import org.bukkit.potion.PotionEffect;
import org.bukkit.util.Vector;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Actions and checks used by the custom rules. Items, mobs, sounds and particles
 * are looked up by name so the same code works across Minecraft versions.
 */
public final class RuleActions {

    private RuleActions() {
    }

    private static final Map<String, String> OLD_PARTICLE_NAMES = Map.of(
            "HAPPY_VILLAGER", "VILLAGER_HAPPY",
            "TOTEM_OF_UNDYING", "TOTEM",
            "ENCHANT", "ENCHANTMENT_TABLE",
            "LARGE_SMOKE", "SMOKE_LARGE");

    // ---------- checks ----------

    public static boolean chance(double percent) {
        return percent >= 100 || ThreadLocalRandom.current().nextDouble(100) < percent;
    }

    public static boolean holding(Player p, String material) {
        return p != null && p.getInventory().getItemInMainHand().getType().name().equals(material);
    }

    public static boolean block(String type, String filter) {
        return switch (filter) {
            case "#ANY" -> true;
            case "#ORE" -> type.endsWith("_ORE") || type.equals("ANCIENT_DEBRIS");
            case "#LOG" -> type.endsWith("_LOG") || type.endsWith("_STEM") || type.endsWith("_WOOD");
            case "#LEAVES" -> type.endsWith("_LEAVES");
            default -> type.equals(filter);
        };
    }

    public static boolean entity(Entity e, String filter) {
        if (e == null) return false;
        return switch (filter) {
            case "#ANY" -> true;
            case "#HOSTILE" -> e instanceof Monster || e instanceof Slime || e instanceof Ghast || e instanceof Phantom || e instanceof Shulker;
            case "#ANIMAL" -> e instanceof Animals;
            case "#PLAYER" -> e instanceof Player;
            case "#BOSS" -> e instanceof Boss;
            default -> e.getType().name().equals(filter);
        };
    }

    public static boolean cause(String cause, String filter) {
        return switch (filter) {
            case "FIRE" -> cause.equals("FIRE") || cause.equals("FIRE_TICK") || cause.equals("HOT_FLOOR");
            case "EXPLOSION" -> cause.endsWith("EXPLOSION");
            case "PROJECTILE" -> cause.equals("PROJECTILE");
            default -> cause.equals(filter);
        };
    }

    public static boolean world(Entity e, String name) {
        if (e == null) return false;
        return switch (name) {
            case "nether" -> e.getWorld().getEnvironment() == World.Environment.NETHER;
            case "end" -> e.getWorld().getEnvironment() == World.Environment.THE_END;
            default -> e.getWorld().getEnvironment() == World.Environment.NORMAL;
        };
    }

    public static boolean night(World w) {
        long t = w.getTime();
        return t >= 13000 && t <= 23000;
    }

    // ---------- items ----------

    public static void give(Player p, String material, int amount) {
        Material m = Material.matchMaterial(material);
        if (m == null || m.isAir()) return;
        int left = Math.max(1, amount);
        while (left > 0) {
            int n = Math.min(left, m.getMaxStackSize());
            Util.give(p, new ItemStack(m, n));
            left -= n;
        }
    }

    public static void drop(Location at, String material, int amount) {
        Material m = Material.matchMaterial(material);
        if (m == null || m.isAir() || at.getWorld() == null) return;
        int left = Math.max(1, amount);
        while (left > 0) {
            int n = Math.min(left, m.getMaxStackSize());
            at.getWorld().dropItemNaturally(at, new ItemStack(m, n));
            left -= n;
        }
    }

    public static void extraBlockDrops(Block block, Player p, int multiplier) {
        Collection<ItemStack> drops = block.getDrops(p.getInventory().getItemInMainHand(), p);
        Location at = block.getLocation().add(0.5, 0.5, 0.5);
        for (int i = 1; i < multiplier; i++) {
            for (ItemStack d : drops) block.getWorld().dropItemNaturally(at, d.clone());
        }
    }

    public static void extraDrops(List<ItemStack> drops, int multiplier) {
        if (drops == null) return;
        List<ItemStack> copy = new ArrayList<>(drops);
        for (int i = 1; i < multiplier; i++) {
            for (ItemStack d : copy) drops.add(d.clone());
        }
    }

    public static void xp(Player p, int amount, boolean levels) {
        if (levels) p.giveExpLevels(amount);
        else p.giveExp(amount);
    }

    // ---------- health ----------

    private static AttributeInstance maxHealth(LivingEntity e) {
        Attribute a = Registry.ATTRIBUTE.get(NamespacedKey.minecraft("max_health"));
        if (a == null) a = Registry.ATTRIBUTE.get(NamespacedKey.minecraft("generic.max_health"));
        return a == null ? null : e.getAttribute(a);
    }

    public static void heal(LivingEntity e, double hearts) {
        AttributeInstance max = maxHealth(e);
        double cap = max == null ? 20 : max.getValue();
        e.setHealth(hearts <= 0 ? cap : Math.min(cap, e.getHealth() + hearts * 2));
        if (hearts <= 0) e.setFireTicks(0);
    }

    public static void feed(Player p) {
        p.setFoodLevel(20);
        p.setSaturation(20f);
    }

    public static void damage(LivingEntity e, double hearts, Entity source) {
        if (source != null && source != e) e.damage(hearts * 2, source);
        else e.damage(hearts * 2);
    }

    public static void kill(LivingEntity e) {
        e.setHealth(0);
    }

    public static void effect(LivingEntity e, String key, int seconds, int level) {
        Util.addEffect(e, key, seconds * 20, Math.max(0, level - 1));
    }

    public static void clearEffects(LivingEntity e) {
        for (PotionEffect effect : new ArrayList<>(e.getActivePotionEffects())) e.removePotionEffect(effect.getType());
    }

    // ---------- world ----------

    public static void lightning(Location at, boolean harmless) {
        if (at.getWorld() == null) return;
        if (harmless) at.getWorld().strikeLightningEffect(at);
        else at.getWorld().strikeLightning(at);
    }

    public static void explode(Location at, float power, boolean breakBlocks, Entity source) {
        if (at.getWorld() != null) at.getWorld().createExplosion(at, power, false, breakBlocks, source);
    }

    public static void fire(Entity e, int seconds) {
        e.setFireTicks(Math.max(e.getFireTicks(), seconds * 20));
    }

    public static void launch(Entity e, double power) {
        e.setVelocity(e.getVelocity().setY(power));
        e.setFallDistance(0f);
    }

    public static void dash(Entity e, double power) {
        Vector v = e.getLocation().getDirection().normalize().multiply(power);
        v.setY(Math.max(0.3, v.getY()));
        e.setVelocity(v);
        e.setFallDistance(0f);
    }

    public static void knockback(Entity e, Location from, double power) {
        Vector away = e.getLocation().toVector().subtract(from.toVector());
        if (away.lengthSquared() < 0.01) away = new Vector(0, 0, 1);
        e.setVelocity(away.normalize().multiply(power).setY(0.45));
    }

    public static void toSpawn(Entity e) {
        e.teleport(Bukkit.getWorlds().get(0).getSpawnLocation().add(0.5, 0, 0.5));
    }

    public static void randomTeleport(Entity e, int radius) {
        World w = e.getWorld();
        ThreadLocalRandom r = ThreadLocalRandom.current();
        for (int i = 0; i < 16; i++) {
            int x = r.nextInt(-radius, radius + 1);
            int z = r.nextInt(-radius, radius + 1);
            Block top = w.getHighestBlockAt(x, z);
            if (!top.isLiquid() && top.getType().isSolid() && w.getEnvironment() != World.Environment.NETHER) {
                e.teleport(top.getLocation().add(0.5, 1, 0.5));
                return;
            }
        }
    }

    public static void up(Entity e, int blocks) {
        e.teleport(e.getLocation().add(0, blocks, 0));
    }

    public static void spawn(Location at, String type, int amount) {
        EntityType t = Registry.ENTITY_TYPE.get(NamespacedKey.minecraft(type.toLowerCase()));
        if (t == null || !t.isSpawnable() || at.getWorld() == null) return;
        for (int i = 0; i < amount; i++) at.getWorld().spawnEntity(at.clone().add(i % 3 - 1, 0, i / 3 % 3 - 1), t);
    }

    public static void sound(Location at, String key) {
        Sound s = Registry.SOUNDS.get(NamespacedKey.minecraft(key));
        if (s != null && at.getWorld() != null) at.getWorld().playSound(at, s, 1f, 1f);
    }

    public static void particles(Location at, String name) {
        if (at.getWorld() == null) return;
        Particle p = particle(name);
        if (p == null) p = particle(OLD_PARTICLE_NAMES.getOrDefault(name, name));
        if (p != null) at.getWorld().spawnParticle(p, at.clone().add(0, 1, 0), 30, 0.5, 0.7, 0.5, 0.05);
    }

    private static Particle particle(String name) {
        try {
            return Particle.valueOf(name);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    public static void fly(Player p, boolean toggle) {
        boolean on = !toggle || !p.getAllowFlight();
        p.setAllowFlight(on);
        if (!on) p.setFlying(false);
    }

    public static void gamemode(Player p, String mode) {
        try {
            p.setGameMode(GameMode.valueOf(mode));
        } catch (IllegalArgumentException ignored) {
            // unknown mode name
        }
    }

    @SuppressWarnings("deprecation")
    public static void kick(Player p, String message) {
        p.kickPlayer(message);
    }

    public static void console(String command) {
        Bukkit.dispatchCommand(Bukkit.getConsoleSender(), command.startsWith("/") ? command.substring(1) : command);
    }
}
