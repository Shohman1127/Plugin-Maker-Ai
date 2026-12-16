package __PKG__;

import org.bukkit.Sound;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;

import java.util.Collections;
import java.util.List;

/** /fly [player] toggles flight. */
public final class FlyModule implements TabExecutor {

    private final __MAIN__ plugin;

    public FlyModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("fly", this);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        Player target;
        if (args.length > 0) {
            if (!sender.hasPermission(__MAIN__.PERM + ".fly.others")) {
                plugin.msg().send(sender, "no-permission");
                return true;
            }
            target = Util.online(args[0]);
            if (target == null) {
                plugin.msg().send(sender, "player-not-found", "player", args[0]);
                return true;
            }
        } else if (sender instanceof Player self) {
            target = self;
        } else {
            plugin.msg().send(sender, "players-only");
            return true;
        }
        boolean enable = !target.getAllowFlight();
        target.setAllowFlight(enable);
        if (!enable) target.setFlying(false);
        target.setFallDistance(0f);
        plugin.msg().sound(target, Sound.BLOCK_NOTE_BLOCK_PLING);
        plugin.msg().send(target, enable ? "fly-on" : "fly-off");
        if (target != sender) {
            plugin.msg().send(sender, enable ? "fly-on-other" : "fly-off-other", "player", target.getName());
        }
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (args.length == 1 && sender.hasPermission(__MAIN__.PERM + ".fly.others")) return Util.players(args[0]);
        return Collections.emptyList();
    }
}
