package __PKG__;

import org.bukkit.Material;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.enchantments.Enchantment;
import org.bukkit.entity.Item;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.block.BlockDropItemEvent;
import org.bukkit.inventory.ItemStack;

import java.util.concurrent.ThreadLocalRandom;

/** Chance for ores mined with a pickaxe to drop double. */
public final class DoubleDropsModule implements Listener {

    private final __MAIN__ plugin;

    public DoubleDropsModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.listen(this);
    }

    @EventHandler(ignoreCancelled = true)
    public void onDrop(BlockDropItemEvent event) {
        Material type = event.getBlockState().getType();
        String name = type.name();
        if (!name.endsWith("_ORE") && type != Material.ANCIENT_DEBRIS) return;
        Player p = event.getPlayer();
        ItemStack tool = p.getInventory().getItemInMainHand();
        if (plugin.getConfig().getBoolean("double-drops.require-pickaxe", true) && !tool.getType().name().endsWith("_PICKAXE")) return;
        if (plugin.getConfig().getBoolean("double-drops.ignore-silk-touch", true) && tool.containsEnchantment(Enchantment.SILK_TOUCH)) return;
        double chance = plugin.getConfig().getDouble("double-drops.chance-percent", 25);
        if (ThreadLocalRandom.current().nextDouble(100) >= chance) return;
        int multiplier = Math.max(2, plugin.getConfig().getInt("double-drops.multiplier", 2));
        for (Item item : event.getItems()) {
            ItemStack stack = item.getItemStack();
            stack.setAmount(Math.min(stack.getMaxStackSize(), stack.getAmount() * multiplier));
            item.setItemStack(stack);
        }
        plugin.msg().particles(event.getBlock().getLocation().add(0.5, 0.5, 0.5), Particle.HEART, 6);
        plugin.msg().sound(p, Sound.ENTITY_EXPERIENCE_ORB_PICKUP);
        plugin.msg().status(p, "double-drops", "multiplier", multiplier);
    }
}
