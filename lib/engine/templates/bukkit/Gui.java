package __PKG__;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/** Simple clickable chest menus. Items can't be taken out. */
public final class Gui implements Listener {

    private final __MAIN__ plugin;

    public Gui(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    /** Whether list commands should open menus instead of printing to chat. */
    public boolean enabled() {
        return plugin.getConfig().getBoolean("use-gui", false);
    }

    public static final class Menu implements InventoryHolder {
        private final Map<Integer, Consumer<Player>> actions = new HashMap<>();
        private Inventory inventory;

        @Override
        public Inventory getInventory() {
            return inventory;
        }
    }

    public void open(Player player, String title, List<ItemStack> icons, List<Consumer<Player>> actions) {
        int size = Math.min(54, Math.max(9, ((icons.size() + 8) / 9) * 9));
        Menu menu = new Menu();
        menu.inventory = Bukkit.createInventory(menu, size, Msg.color(title));
        for (int i = 0; i < icons.size() && i < size; i++) {
            menu.inventory.setItem(i, icons.get(i));
            if (i < actions.size() && actions.get(i) != null) menu.actions.put(i, actions.get(i));
        }
        player.openInventory(menu.inventory);
    }

    public static ItemStack icon(Material material, String name, String... lore) {
        ItemStack item = new ItemStack(material);
        ItemMeta meta = item.getItemMeta();
        if (meta != null) {
            meta.setDisplayName(Msg.color(name));
            List<String> lines = new ArrayList<>();
            for (String line : lore) lines.add(Msg.color(line));
            meta.setLore(lines);
            item.setItemMeta(meta);
        }
        return item;
    }

    @EventHandler
    public void onClick(InventoryClickEvent event) {
        if (!(event.getInventory().getHolder() instanceof Menu menu)) return;
        event.setCancelled(true);
        if (event.getRawSlot() < 0 || event.getRawSlot() >= event.getInventory().getSize()) return;
        Consumer<Player> action = menu.actions.get(event.getRawSlot());
        if (action != null && event.getWhoClicked() instanceof Player player) {
            player.closeInventory();
            action.accept(player);
        }
    }

    @EventHandler
    public void onDrag(InventoryDragEvent event) {
        if (event.getInventory().getHolder() instanceof Menu) event.setCancelled(true);
    }
}
