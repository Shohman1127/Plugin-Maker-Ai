package __PKG__;

import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabExecutor;
import org.bukkit.entity.Player;

import java.util.Collections;
import java.util.List;

/** /heal [player] and /feed [player] with per-player cooldowns. */
public final class HealModule implements TabExecutor {

    private final __MAIN__ plugin;

    public HealModule(__MAIN__ plugin) {
        this.plugin = plugin;
    }

    public void enable() {
        plugin.register("heal", this);
        plugin.register("feed", this);
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        boolean heal = command.getName().equalsIgnoreCase("heal");
        String node = __MAIN__.PERM + (heal ? ".heal" : ".feed");
        Player target;
        if (args.length > 0) {
            if (!sender.hasPermission(node + ".others")) {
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

        if (sender instanceof Player self && target == self && !self.hasPermission(node + ".bypass")) {
            String key = heal ? "heal" : "feed";
            long left = plugin.cooldowns().remaining(key, self.getUniqueId());
            if (left > 0) {
                plugin.msg().status(self, "cooldown", "time", Msg.time(left));
                return true;
            }
            plugin.cooldowns().start(key, self.getUniqueId(),
                    plugin.getConfig().getLong("heal." + key + "-cooldown-seconds", 60));
        }

        if (heal) {
            target.setHealth(Util.maxHealth(target));
            target.setFireTicks(0);
            if (plugin.getConfig().getBoolean("heal.clear-negative-effects", true)) Util.clearNegativeEffects(target);
        }
        target.setFoodLevel(20);
        target.setSaturation(heal ? 10f : 20f);
        plugin.msg().sound(target, Sound.ENTITY_PLAYER_LEVELUP);
        plugin.msg().particles(target.getLocation().add(0, 1, 0), heal ? Particle.HEART : Particle.NOTE, 8);
        plugin.msg().send(target, heal ? "healed" : "fed");
        if (target != sender) plugin.msg().send(sender, heal ? "healed-other" : "fed-other", "player", target.getName());
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        String node = __MAIN__.PERM + "." + command.getName().toLowerCase() + ".others";
        if (args.length == 1 && sender.hasPermission(node)) return Util.players(args[0]);
        return Collections.emptyList();
    }
}
