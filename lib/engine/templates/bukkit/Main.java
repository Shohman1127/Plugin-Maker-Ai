package __PKG__;

import org.bukkit.command.PluginCommand;
import org.bukkit.command.TabExecutor;
import org.bukkit.event.Listener;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.ArrayList;
import java.util.List;

/**
 * __NAME__ main class. Loads the config, player data and every feature module.
 */
public final class __MAIN__ extends JavaPlugin {

    /** Every permission node of this plugin starts with this. */
    public static final String PERM = "__PERM__";

    private Msg msg;
    private DataStore data;
    private Cooldowns cooldowns;
    private Gui gui;
    private Teleporter teleporter;
    private AdminCommand admin;
    private final List<Runnable> reloadHooks = new ArrayList<>();
    private final List<Runnable> shutdownHooks = new ArrayList<>();

    @Override
    public void onEnable() {
        saveDefaultConfig();
        msg = new Msg(this);
        data = new DataStore(this);
        cooldowns = new Cooldowns();
        gui = new Gui(this);
        teleporter = new Teleporter(this);
        admin = new AdminCommand(this);
        listen(data);
        listen(gui);
        listen(teleporter);

//__MODULES__
        register("__ADMIN__", admin);
        getServer().getScheduler().runTaskTimer(this, data::saveIfDirty, 20L * 60, 20L * 60);
        getLogger().info("__NAME__ enabled with __COUNT__ feature(s).");
    }

    @Override
    public void onDisable() {
        for (Runnable hook : shutdownHooks) {
            try {
                hook.run();
            } catch (RuntimeException e) {
                getLogger().warning("Shutdown hook failed: " + e.getMessage());
            }
        }
        if (msg != null) msg.clearBars();
        if (data != null) data.save();
    }

    /** Reloads config.yml and lets every module pick up the new values. */
    public void reloadAll() {
        reloadConfig();
        msg.reload();
        for (Runnable hook : reloadHooks) hook.run();
    }

    public void register(String name, TabExecutor executor) {
        PluginCommand command = getCommand(name);
        if (command == null) {
            getLogger().warning("Command /" + name + " is missing from plugin.yml");
            return;
        }
        command.setExecutor(executor);
        command.setTabCompleter(executor);
    }

    public void listen(Listener listener) {
        getServer().getPluginManager().registerEvents(listener, this);
    }

    public void onReload(Runnable hook) { reloadHooks.add(hook); }
    public void onShutdown(Runnable hook) { shutdownHooks.add(hook); }

    public Msg msg() { return msg; }
    public DataStore data() { return data; }
    public Cooldowns cooldowns() { return cooldowns; }
    public Gui gui() { return gui; }
    public Teleporter teleporter() { return teleporter; }
    public AdminCommand admin() { return admin; }
}
