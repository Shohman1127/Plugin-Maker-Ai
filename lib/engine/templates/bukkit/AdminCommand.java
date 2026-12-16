package __PKG__;

import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** /__ADMIN__ reload | help | version, plus subcommands added by modules. */
public final class AdminCommand implements TabExecutor {

    /** A subcommand that a module adds to /__ADMIN__. */
    public interface Sub {
        void run(CommandSender sender, String[] args);

        default List<String> tab(CommandSender sender, String[] args) {
            return Collections.emptyList();
        }
    }

    private final __MAIN__ plugin;
    private final Map<String, Sub> subs = new LinkedHashMap<>();
    private final Map<String, String> usages = new LinkedHashMap<>();

    public AdminCommand(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void add(String name, String usage, Sub sub) {
        subs.put(name, sub);
        usages.put(name, usage);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (args.length == 0 || args[0].equalsIgnoreCase("help")) {
            plugin.msg().send(sender, "admin-help-header", "version", plugin.getDescription().getVersion());
            sender.sendMessage(Msg.color("&7/" + label + " reload"));
            for (String usage : usages.values()) sender.sendMessage(Msg.color("&7/" + label + " " + usage));
            return true;
        }
        String name = args[0].toLowerCase();
        if (name.equals("reload")) {
            if (!sender.hasPermission(__MAIN__.PERM + ".admin")) {
                plugin.msg().send(sender, "no-permission");
                return true;
            }
            plugin.reloadAll();
            plugin.msg().send(sender, "reloaded");
            return true;
        }
        if (name.equals("version")) {
            sender.sendMessage(Msg.color("&a" + plugin.getName() + " &7v" + plugin.getDescription().getVersion()));
            return true;
        }
        Sub sub = subs.get(name);
        if (sub == null) {
            plugin.msg().send(sender, "unknown-subcommand", "label", label);
            return true;
        }
        if (!sender.hasPermission(__MAIN__.PERM + ".admin")) {
            plugin.msg().send(sender, "no-permission");
            return true;
        }
        sub.run(sender, Arrays.copyOfRange(args, 1, args.length));
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (args.length == 1) {
            List<String> names = new ArrayList<>(List.of("help", "reload", "version"));
            if (sender.hasPermission(__MAIN__.PERM + ".admin")) names.addAll(subs.keySet());
            return Util.match(args[0], names);
        }
        Sub sub = subs.get(args[0].toLowerCase());
        if (sub != null && sender.hasPermission(__MAIN__.PERM + ".admin")) {
            return sub.tab(sender, Arrays.copyOfRange(args, 1, args.length));
        }
        return Collections.emptyList();
    }
}
