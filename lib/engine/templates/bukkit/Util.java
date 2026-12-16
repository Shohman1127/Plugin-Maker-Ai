package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.NamespacedKey;
import org.bukkit.OfflinePlayer;
import org.bukkit.Registry;
import org.bukkit.attribute.Attribute;
import org.bukkit.attribute.AttributeInstance;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Small helpers shared by every module. Written to work across Minecraft versions. */
public final class Util {

    private Util() {
    }

    private static final Set<String> NEGATIVE_EFFECTS = Set.of(
            "slowness", "mining_fatigue", "instant_damage", "nausea", "blindness", "hunger",
            "weakness", "poison", "wither", "levitation", "unluck", "bad_omen", "darkness",
            "infested", "oozing", "weaving", "wind_charged", "raid_omen", "trial_omen");

    public static List<String> players(String prefix) {
        List<String> out = new ArrayList<>();
        for (Player p : Bukkit.getOnlinePlayers()) {
            if (p.getName().toLowerCase(Locale.ROOT).startsWith(prefix.toLowerCase(Locale.ROOT))) out.add(p.getName());
        }
        return out;
    }

    public static List<String> match(String prefix, Collection<String> options) {
        List<String> out = new ArrayList<>();
        for (String o : options) {
            if (o.toLowerCase(Locale.ROOT).startsWith(prefix.toLowerCase(Locale.ROOT))) out.add(o);
        }
        return out;
    }

    public static Player online(String name) {
        return Bukkit.getPlayerExact(name);
    }

    @SuppressWarnings("deprecation")
    public static OfflinePlayer known(String name) {
        Player online = Bukkit.getPlayerExact(name);
        if (online != null) return online;
        OfflinePlayer offline = Bukkit.getOfflinePlayer(name);
        return offline.hasPlayedBefore() ? offline : null;
    }

    public static Integer parseInt(String s) {
        try {
            return Integer.parseInt(s);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    public static Double parseAmount(String s) {
        try {
            double d = Double.parseDouble(s);
            return Double.isFinite(d) && d > 0 ? Math.floor(d * 100) / 100 : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    public static String money(double amount) {
        return amount == Math.floor(amount) ? String.valueOf((long) amount) : String.format(Locale.ROOT, "%.2f", amount);
    }

    @SuppressWarnings("deprecation")
    public static PotionEffectType effect(String key) {
        return PotionEffectType.getByKey(NamespacedKey.minecraft(key));
    }

    public static void addEffect(LivingEntity entity, String key, int ticks, int amplifier) {
        PotionEffectType type = effect(key);
        if (type != null) entity.addPotionEffect(new PotionEffect(type, ticks, amplifier));
    }

    public static void clearNegativeEffects(Player player) {
        for (PotionEffect e : new ArrayList<>(player.getActivePotionEffects())) {
            if (NEGATIVE_EFFECTS.contains(e.getType().getKey().getKey())) player.removePotionEffect(e.getType());
        }
    }

    private static Attribute maxHealthAttribute() {
        Attribute a = Registry.ATTRIBUTE.get(NamespacedKey.minecraft("max_health"));
        if (a == null) a = Registry.ATTRIBUTE.get(NamespacedKey.minecraft("generic.max_health"));
        return a;
    }

    public static double maxHealth(Player player) {
        Attribute a = maxHealthAttribute();
        AttributeInstance i = a == null ? null : player.getAttribute(a);
        return i == null ? 20.0 : i.getValue();
    }

    public static void setBaseMaxHealth(Player player, double value) {
        Attribute a = maxHealthAttribute();
        AttributeInstance i = a == null ? null : player.getAttribute(a);
        if (i == null) return;
        i.setBaseValue(value);
        if (player.getHealth() > i.getValue()) player.setHealth(i.getValue());
    }

    public static void give(Player player, ItemStack item) {
        for (ItemStack left : player.getInventory().addItem(item).values()) {
            player.getWorld().dropItemNaturally(player.getLocation(), left);
        }
    }

    public static String coords(Location l) {
        return l.getBlockX() + ", " + l.getBlockY() + ", " + l.getBlockZ();
    }
}
