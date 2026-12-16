package __PKG__;

import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.BlockState;
import org.bukkit.block.Chest;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.entity.EntityExplodeEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.inventory.InventoryCloseEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.persistence.PersistentDataContainer;
import org.bukkit.persistence.PersistentDataType;

import java.util.ArrayList;
import java.util.List;

/** On death, items go into a chest that only the owner can open for a while. */
public final class DeathChestModule implements Listener {

    private final __MAIN__ plugin;
    private final NamespacedKey ownerKey;
    private final NamespacedKey timeKey;

    public DeathChestModule(__MAIN__ plugin) {
        this.plugin = plugin;
        this.ownerKey = new NamespacedKey(plugin, "grave_owner");
        this.timeKey = new NamespacedKey(plugin, "grave_time");
    }

    public void enable() {
        plugin.listen(this);
    }

    @EventHandler(priority = EventPriority.HIGH)
    public void onDeath(PlayerDeathEvent event) {
        if (event.getKeepInventory() || event.getDrops().isEmpty()) return;
        Player p = event.getEntity();
        World world = p.getWorld();
        Location base = p.getLocation().getBlock().getLocation();
        if (base.getY() < world.getMinHeight()) base.setY(world.getMinHeight() + 1);
        if (base.getY() >= world.getMaxHeight() - 2) base.setY(world.getMaxHeight() - 3);
        Block first = findSpot(base);
        if (first == null) return;

        List<ItemStack> items = new ArrayList<>(event.getDrops());
        event.getDrops().clear();
        List<ItemStack> leftover = fill(first, p, items);
        if (!leftover.isEmpty()) {
            Block second = first.getRelative(0, 1, 0);
            if (second.getType().isAir()) leftover = fill(second, p, leftover);
        }
        for (ItemStack item : leftover) world.dropItemNaturally(base, item);
        plugin.msg().send(p, "grave-created", "coords", Util.coords(first.getLocation()),
                "minutes", plugin.getConfig().getInt("graves.protection-minutes", 10));
    }

    private Block findSpot(Location base) {
        for (int dy = 0; dy < 6; dy++) {
            Block b = base.clone().add(0, dy, 0).getBlock();
            if ((b.getType().isAir() || b.isLiquid()) && b.getY() < b.getWorld().getMaxHeight() - 1) return b;
        }
        return null;
    }

    private List<ItemStack> fill(Block block, Player owner, List<ItemStack> items) {
        block.setType(Material.CHEST);
        BlockState state = block.getState();
        if (!(state instanceof Chest chest)) return items;
        PersistentDataContainer pdc = chest.getPersistentDataContainer();
        pdc.set(ownerKey, PersistentDataType.STRING, owner.getUniqueId().toString());
        pdc.set(timeKey, PersistentDataType.LONG, System.currentTimeMillis());
        chest.update();
        Inventory inv = ((Chest) block.getState()).getBlockInventory();
        List<ItemStack> leftover = new ArrayList<>();
        for (ItemStack item : items) {
            if (item == null || item.getType().isAir()) continue;
            leftover.addAll(inv.addItem(item).values());
        }
        return leftover;
    }

    private boolean isGrave(Block block) {
        return block.getState() instanceof Chest chest
                && chest.getPersistentDataContainer().has(ownerKey, PersistentDataType.STRING);
    }

    private boolean locked(Block block, Player p) {
        if (!(block.getState() instanceof Chest chest)) return false;
        PersistentDataContainer pdc = chest.getPersistentDataContainer();
        String owner = pdc.get(ownerKey, PersistentDataType.STRING);
        if (owner == null || owner.equals(p.getUniqueId().toString())) return false;
        if (p.hasPermission(__MAIN__.PERM + ".graves.bypass")) return false;
        Long created = pdc.get(timeKey, PersistentDataType.LONG);
        long protect = plugin.getConfig().getLong("graves.protection-minutes", 10) * 60_000L;
        return created != null && System.currentTimeMillis() - created < protect;
    }

    @EventHandler(ignoreCancelled = true)
    public void onOpen(PlayerInteractEvent event) {
        if (event.getAction() != Action.RIGHT_CLICK_BLOCK || event.getClickedBlock() == null) return;
        Block block = event.getClickedBlock();
        if (block.getType() == Material.CHEST && isGrave(block) && locked(block, event.getPlayer())) {
            event.setCancelled(true);
            plugin.msg().send(event.getPlayer(), "grave-locked");
        }
    }

    @EventHandler(ignoreCancelled = true)
    public void onBreak(BlockBreakEvent event) {
        Block block = event.getBlock();
        if (block.getType() == Material.CHEST && isGrave(block) && locked(block, event.getPlayer())) {
            event.setCancelled(true);
            plugin.msg().send(event.getPlayer(), "grave-locked");
        }
    }

    @EventHandler(ignoreCancelled = true)
    public void onExplode(EntityExplodeEvent event) {
        event.blockList().removeIf(b -> b.getType() == Material.CHEST && isGrave(b));
    }

    @EventHandler
    public void onClose(InventoryCloseEvent event) {
        if (!(event.getInventory().getHolder() instanceof Chest chest)) return;
        Block block = chest.getBlock();
        if (isGrave(block) && event.getInventory().isEmpty()) {
            block.setType(Material.AIR);
            plugin.msg().send(event.getPlayer(), "grave-emptied");
        }
    }
}
