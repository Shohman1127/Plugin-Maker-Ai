// Velocity proxy features for the built-in engine.
import { near } from "./catalog.js";

const q = (s) => String(s).replace(/\\/g, "\\\\").replace(/\n/g, "\\n");

export const VELOCITY_FEATURES = [
  {
    id: "lobby",
    title: "Lobby / hub command",
    match: /\/lobby|\/hub|\blobby\b|\bhub\b/i,
    params(t) {
      const named = t.match(/server (?:named|called) ['"]?([\w-]+)/i) || t.match(/to (?:the )?['"]([\w-]+)['"]/i);
      return { server: named ? named[1] : "lobby" };
    },
    describe: (p) => `/lobby and /hub send players to the "${p.server}" server`,
    props: (p) => ({ "lobby.server": p.server }),
    messages: {
      "lobby.already": "&cYou're already in the lobby.",
      "lobby.missing": "&cThe lobby server isn't available right now.",
      "lobby.sending": "&aSending you to the lobby...",
    },
    commands: ["lobby (alias /hub)"],
  },
  {
    id: "staffchat",
    title: "Network staff chat",
    match: /staff ?chat|admin chat|\/sc\b/i,
    params: () => ({}),
    describe: () => "/staffchat (alias /sc) across every server, with staff join/leave alerts",
    props: () => ({}),
    messages: {
      "staffchat.format": "&d[Staff] &7[{server}] &f{player}&7: &d{message}",
      "staffchat.joined": "&d{player} joined the network.",
      "staffchat.left": "&d{player} left the network.",
      "staffchat.usage": "&7Usage: /staffchat <message>",
    },
    commands: ["staffchat <message> (alias /sc)"],
  },
  {
    id: "announcer",
    title: "Network announcements",
    match: /announce(ments?|r)?|auto[- ]?(broadcast|messages?)|broadcast/i,
    params(t) {
      const quoted = [...t.matchAll(/"([^"]{3,140})"/g)].map((m) => m[1]);
      return {
        interval: Math.max(10, Math.min(86400, near(t, /every|interval/) ?? 300)),
        messages: quoted.length ? quoted : ["&eTip: &7Use &f/lobby&7 to return to the hub.", "&eTip: &7Invite your friends!"],
      };
    },
    describe: (p) => `${p.messages.length} network-wide announcement(s) every ${p.interval}s`,
    props: (p) => ({ "announcer.interval-seconds": String(p.interval), "announcer.messages": p.messages.join(" | ") }),
    messages: {},
    commands: [],
  },
];

function main(ctx, features, perm) {
  const { ident } = ctx;
  const has = (id) => features.some((f) => f.def.id === id);
  return `package ${ident.pkg};

import com.google.inject.Inject;
import com.velocitypowered.api.command.CommandMeta;
import com.velocitypowered.api.command.SimpleCommand;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.proxy.ProxyInitializeEvent;
import com.velocitypowered.api.plugin.Plugin;
import com.velocitypowered.api.plugin.annotation.DataDirectory;
import com.velocitypowered.api.proxy.ProxyServer;
import org.slf4j.Logger;

import java.nio.file.Path;

/** ${ident.displayName} main class for Velocity. */
@Plugin(id = "${ident.id}", name = "${ident.displayName.replace(/"/g, "")}", version = "${ident.version}", authors = {"${ident.author.replace(/"/g, "")}"})
public final class ${ident.className} {

    public static final String PERM = "${perm}";

    private final ProxyServer server;
    private final Logger logger;
    private final Config config;

    @Inject
    public ${ident.className}(ProxyServer server, Logger logger, @DataDirectory Path dataDirectory) {
        this.server = server;
        this.logger = logger;
        this.config = new Config(dataDirectory, logger);
    }

    @Subscribe
    public void onInitialize(ProxyInitializeEvent event) {
        config.load();
${has("lobby") ? "        new LobbyCommand(this).register();\n" : ""}${has("staffchat") ? "        new StaffChat(this).register();\n" : ""}${has("announcer") ? "        new Announcer(this).start();\n" : ""}        CommandMeta meta = server.getCommandManager().metaBuilder("${ident.id}").plugin(this).build();
        server.getCommandManager().register(meta, (SimpleCommand) invocation -> {
            if (!invocation.source().hasPermission(PERM + ".admin")) {
                invocation.source().sendMessage(config.message("no-permission"));
                return;
            }
            config.load();
            invocation.source().sendMessage(config.message("reloaded"));
        });
        logger.info("${ident.displayName.replace(/"/g, "")} enabled with ${features.length} feature(s).");
    }

    public ProxyServer server() {
        return server;
    }

    public Logger logger() {
        return logger;
    }

    public Config config() {
        return config;
    }
}
`;
}

function configClass(ctx) {
  return `package ${ctx.ident.pkg};

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.serializer.legacy.LegacyComponentSerializer;
import org.slf4j.Logger;

import java.io.IOException;
import java.io.InputStream;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

/** Reads config.properties from the plugin folder, creating it with defaults first. */
public final class Config {

    private final Path folder;
    private final Logger logger;
    private final Properties props = new Properties();

    public Config(Path folder, Logger logger) {
        this.folder = folder;
        this.logger = logger;
    }

    public void load() {
        Path file = folder.resolve("config.properties");
        try {
            if (Files.notExists(file)) {
                Files.createDirectories(folder);
                try (InputStream in = Config.class.getResourceAsStream("/config.properties")) {
                    if (in != null) Files.copy(in, file);
                }
            }
            props.clear();
            try (Reader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
                props.load(reader);
            }
        } catch (IOException e) {
            logger.warn("Could not load config.properties: {}", e.getMessage());
        }
    }

    public String get(String key, String fallback) {
        return props.getProperty(key, fallback);
    }

    public int getInt(String key, int fallback) {
        try {
            return Integer.parseInt(props.getProperty(key, String.valueOf(fallback)).trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    public List<String> list(String key) {
        List<String> out = new ArrayList<>();
        for (String part : props.getProperty(key, "").split("\\\\|")) {
            if (!part.isBlank()) out.add(part.trim());
        }
        return out;
    }

    public static Component color(String text) {
        return LegacyComponentSerializer.legacyAmpersand().deserialize(text);
    }

    public Component message(String key, String... pairs) {
        String text = props.getProperty("prefix", "") + props.getProperty("messages." + key, key);
        for (int i = 0; i + 1 < pairs.length; i += 2) text = text.replace("{" + pairs[i] + "}", pairs[i + 1]);
        return color(text);
    }
}
`;
}

function lobbyClass(ctx) {
  const { ident } = ctx;
  return `package ${ident.pkg};

import com.velocitypowered.api.command.CommandMeta;
import com.velocitypowered.api.command.SimpleCommand;
import com.velocitypowered.api.proxy.Player;
import com.velocitypowered.api.proxy.server.RegisteredServer;

import java.util.Optional;

/** /lobby and /hub. */
public final class LobbyCommand implements SimpleCommand {

    private final ${ident.className} plugin;

    public LobbyCommand(${ident.className} plugin) {
        this.plugin = plugin;
    }

    public void register() {
        CommandMeta meta = plugin.server().getCommandManager().metaBuilder("lobby").aliases("hub").plugin(plugin).build();
        plugin.server().getCommandManager().register(meta, this);
    }

    @Override
    public void execute(Invocation invocation) {
        if (!(invocation.source() instanceof Player player)) {
            invocation.source().sendMessage(plugin.config().message("players-only"));
            return;
        }
        String name = plugin.config().get("lobby.server", "lobby");
        Optional<RegisteredServer> target = plugin.server().getServer(name);
        if (target.isEmpty()) {
            player.sendMessage(plugin.config().message("lobby.missing"));
            return;
        }
        boolean already = player.getCurrentServer()
                .map(s -> s.getServerInfo().getName().equalsIgnoreCase(name))
                .orElse(false);
        if (already) {
            player.sendMessage(plugin.config().message("lobby.already"));
            return;
        }
        player.sendMessage(plugin.config().message("lobby.sending"));
        player.createConnectionRequest(target.get()).connectWithIndication();
    }
}
`;
}

function staffClass(ctx) {
  const { ident } = ctx;
  return `package ${ident.pkg};

import com.velocitypowered.api.command.CommandMeta;
import com.velocitypowered.api.command.CommandSource;
import com.velocitypowered.api.command.SimpleCommand;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.connection.DisconnectEvent;
import com.velocitypowered.api.event.connection.PostLoginEvent;
import com.velocitypowered.api.proxy.Player;
import net.kyori.adventure.text.Component;

/** Network-wide staff chat with join and leave alerts. */
public final class StaffChat implements SimpleCommand {

    private final ${ident.className} plugin;

    public StaffChat(${ident.className} plugin) {
        this.plugin = plugin;
    }

    public void register() {
        CommandMeta meta = plugin.server().getCommandManager().metaBuilder("staffchat").aliases("sc").plugin(plugin).build();
        plugin.server().getCommandManager().register(meta, this);
        plugin.server().getEventManager().register(plugin, this);
    }

    private void broadcast(Component message) {
        for (Player p : plugin.server().getAllPlayers()) {
            if (p.hasPermission(${ident.className}.PERM + ".staffchat")) p.sendMessage(message);
        }
        plugin.server().getConsoleCommandSource().sendMessage(message);
    }

    @Override
    public void execute(Invocation invocation) {
        CommandSource source = invocation.source();
        if (invocation.arguments().length == 0) {
            source.sendMessage(plugin.config().message("staffchat.usage"));
            return;
        }
        String name = source instanceof Player p ? p.getUsername() : "Console";
        String server = source instanceof Player p ? p.getCurrentServer().map(s -> s.getServerInfo().getName()).orElse("proxy") : "proxy";
        broadcast(plugin.config().message("staffchat.format", "player", name, "server", server,
                "message", String.join(" ", invocation.arguments())));
    }

    @Override
    public boolean hasPermission(Invocation invocation) {
        return invocation.source().hasPermission(${ident.className}.PERM + ".staffchat");
    }

    @Subscribe
    public void onJoin(PostLoginEvent event) {
        if (event.getPlayer().hasPermission(${ident.className}.PERM + ".staffchat")) {
            broadcast(plugin.config().message("staffchat.joined", "player", event.getPlayer().getUsername()));
        }
    }

    @Subscribe
    public void onLeave(DisconnectEvent event) {
        if (event.getPlayer().hasPermission(${ident.className}.PERM + ".staffchat")) {
            broadcast(plugin.config().message("staffchat.left", "player", event.getPlayer().getUsername()));
        }
    }
}
`;
}

function announcerClass(ctx) {
  const { ident } = ctx;
  return `package ${ident.pkg};

import java.util.List;
import java.util.concurrent.TimeUnit;

/** Broadcasts messages to the whole network on a timer. */
public final class Announcer {

    private final ${ident.className} plugin;
    private int next;

    public Announcer(${ident.className} plugin) {
        this.plugin = plugin;
    }

    public void start() {
        long interval = Math.max(10, plugin.config().getInt("announcer.interval-seconds", 300));
        plugin.server().getScheduler().buildTask(plugin, this::announce)
                .delay(interval, TimeUnit.SECONDS)
                .repeat(interval, TimeUnit.SECONDS)
                .schedule();
    }

    private void announce() {
        List<String> messages = plugin.config().list("announcer.messages");
        if (messages.isEmpty() || plugin.server().getPlayerCount() == 0) return;
        String text = plugin.config().get("announcer.prefix", "&6&l» &r") + messages.get(next++ % messages.size());
        plugin.server().sendMessage(Config.color(text));
    }
}
`;
}

export function velocityProject(ctx, description, { detect }) {
  const result = detect(description, "velocity");
  if (!result.features.length) {
    throw Object.assign(new Error(`For Velocity the built-in engine can build: ${VELOCITY_FEATURES.map((f) => f.title.toLowerCase()).join(", ")}. Describe one of those.`), { engine: true });
  }
  const { ident } = ctx;
  const perm = ctx.options.permissionPrefix || ident.id;
  const dir = `src/main/java/${ident.pkg.replace(/\./g, "/")}`;
  const files = [
    { path: ident.mainPath, content: main(ctx, result.features, perm) },
    { path: `${dir}/Config.java`, content: configClass(ctx) },
  ];
  const has = (id) => result.features.some((f) => f.def.id === id);
  if (has("lobby")) files.push({ path: `${dir}/LobbyCommand.java`, content: lobbyClass(ctx) });
  if (has("staffchat")) files.push({ path: `${dir}/StaffChat.java`, content: staffClass(ctx) });
  if (has("announcer")) files.push({ path: `${dir}/Announcer.java`, content: announcerClass(ctx) });

  const props = {
    prefix: ctx.options.prefix ? `${ctx.options.prefix.trim()} ` : "",
    "messages.no-permission": "&cYou don't have permission.",
    "messages.players-only": "&cOnly players can do that.",
    "messages.reloaded": "&aConfig reloaded.",
    "announcer.prefix": "&6&l» &r",
  };
  for (const f of result.features) {
    Object.assign(props, f.def.props(f.params));
    for (const [k, v] of Object.entries(f.def.messages)) props[`messages.${k}`] = v;
  }
  files.push({
    path: "src/main/resources/config.properties",
    content: `# ${ident.displayName} configuration. Colors use & codes. Separate announcements with |\n` +
      Object.entries(props).map(([k, v]) => `${k}=${q(v)}`).join("\n") + "\n",
  });

  const plan = ["## What the engine built", "", ...result.features.map((f) => `- **${f.def.title}**: ${f.def.describe(f.params)}`)];
  if (result.unknown.length) plan.push("", "## Not built", "", "Not in the built-in engine's Velocity library yet:", "", ...result.unknown.map((s) => `- ${s}`));
  const notes = [
    `# ${ident.displayName}`, "", "Velocity proxy plugin generated by the Plugin Maker engine.", "", "## Commands", "",
    `- \`/${ident.id}\`: reload config (\`${perm}.admin\`)`,
    ...result.features.flatMap((f) => f.def.commands.map((c) => `- \`/${c}\``)),
    has("staffchat") ? `\nStaff need \`${perm}.staffchat\`.` : "",
    "", "## Build", "", "Run `mvn package`, then put the jar from `target/` into Velocity's `plugins` folder.",
  ].join("\n");
  return { files, plan: plan.join("\n"), notes, features: result.features.map((f) => f.def.id), unknown: result.unknown };
}
