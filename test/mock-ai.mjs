// A fake OpenAI-compatible AI for local testing. Not used in production.
import http from "node:http";

const PORT = process.env.MOCK_PORT || 4010;
let pendingRest = null;

function project(all) {
  const main = (all.match(/Main class: ([\w.]+)/) || [])[1] || "com.example.demo.Demo";
  const pkg = main.split(".").slice(0, -1).join(".");
  const cls = main.split(".").pop();
  const dir = `src/main/java/${pkg.replace(/\./g, "/")}`;
  return { main, pkg, cls, dir };
}

function respond(messages) {
  const last = messages.at(-1).content;
  const all = messages.map((m) => m.content).join("\n");
  const { main, pkg, cls, dir } = project(all);

  if (/technical plan/i.test(last)) return { text: "## Summary\nHeals players.\n\n- `/heal` heals you\n- Cooldown 60s\n" };
  if (/cut off/.test(last)) { const t = pendingRest; pendingRest = null; return { text: t }; }
  if (/reviewing a generated/i.test(last)) {
    return { text: `=== FILE: ${dir}/HealCommand.java ===\npackage ${pkg};\n\nimport org.bukkit.command.*;\nimport org.bukkit.entity.Player;\n\npublic class HealCommand implements CommandExecutor {\n    @Override\n    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {\n        if (sender instanceof Player p) {\n            p.setHealth(p.getAttribute(org.bukkit.attribute.Attribute.MAX_HEALTH).getValue());\n        }\n        return true;\n    }\n}\n=== END FILE ===` };
  }
  if (/failed to compile/i.test(last)) return { text: "NO_CHANGES" };
  if (/Apply this change request/i.test(last)) {
    return { text: `=== FILE: src/main/resources/config.yml ===\ncooldown: 30\n=== END FILE ===\n=== DELETE: src/main/resources/old.yml ===\n=== FILE: pom.xml ===\nshould be ignored\n=== END FILE ===\n=== NOTES ===\nCooldown is now 30 seconds.\n=== END NOTES ===` };
  }
  const full = `=== FILE: src/main/resources/plugin.yml ===
name: ${cls}
version: '\${project.version}'
main: ${main}
api-version: '1.21'
commands:
  heal:
    description: Heal yourself
    permission: healplus.use
=== END FILE ===

=== FILE: src/main/resources/old.yml ===
x: 1
=== END FILE ===

=== FILE: ${dir}/${cls}.java ===
\`\`\`java
package ${pkg};

import org.bukkit.plugin.java.JavaPlugin;

public final class ${cls} extends JavaPlugin {
    @Override
    public void onEnable() {
        getCommand("heal").setExecutor(new HealCommand());
    }
}
\`\`\`
=== END FILE ===

=== FILE: ${dir}/HealCommand.java ===
package ${pkg};

public class HealCommand {
    // TODO
}
=== END FILE ===

=== NOTES ===
A heal plugin.
=== END NOTES ===`;
  const cut = Math.floor(full.length / 2);
  pendingRest = full.slice(cut);
  return { text: full.slice(0, cut), finish: "length" };
}

http.createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  const { messages } = JSON.parse(body);
  const { text, finish = "stop" } = respond(messages);
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  for (let i = 0; i < text.length; i += 40) {
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text.slice(i, i + 40) } }] })}\n\n`);
  }
  res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] })}\n\n`);
  res.end("data: [DONE]\n\n");
}).listen(PORT, () => console.log(`mock AI on ${PORT}`));
