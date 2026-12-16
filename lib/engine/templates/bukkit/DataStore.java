package __PKG__;

import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;

import java.io.File;
import java.io.IOException;
import java.util.Collections;
import java.util.Set;
import java.util.UUID;

/** Saves player and server data to plugins/__MAIN__/data.yml. */
public final class DataStore implements Listener {

    private final __MAIN__ plugin;
    private final File file;
    private final YamlConfiguration yaml;
    private boolean dirty;

    public DataStore(__MAIN__ plugin) {
        this.plugin = plugin;
        this.file = new File(plugin.getDataFolder(), "data.yml");
        this.yaml = YamlConfiguration.loadConfiguration(file);
    }

    public YamlConfiguration yaml() {
        return yaml;
    }

    public static String player(UUID id, String key) {
        return "players." + id + "." + key;
    }

    public void set(String path, Object value) {
        yaml.set(path, value);
        dirty = true;
    }

    public Set<String> playerIds() {
        ConfigurationSection s = yaml.getConfigurationSection("players");
        return s == null ? Collections.emptySet() : s.getKeys(false);
    }

    public String nameOf(String uuid) {
        return yaml.getString("players." + uuid + ".name", uuid.substring(0, 8));
    }

    public void saveIfDirty() {
        if (dirty) save();
    }

    public void save() {
        try {
            if (!plugin.getDataFolder().exists() && !plugin.getDataFolder().mkdirs()) return;
            yaml.save(file);
            dirty = false;
        } catch (IOException e) {
            plugin.getLogger().warning("Could not save data.yml: " + e.getMessage());
        }
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        set(player(event.getPlayer().getUniqueId(), "name"), event.getPlayer().getName());
    }
}
