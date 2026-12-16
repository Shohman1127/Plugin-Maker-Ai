// Writes a minimal Fabric project using the server's build files, for a Gradle compile check.
import fs from "node:fs";
import path from "node:path";
import { buildContext, makeIdentity } from "../lib/project.js";

const out = process.argv[2] || "/home/claude/fabric-smoke";
const mc = process.argv[3] || "1.21.11";
const ident = makeIdentity({ name: "Smoke Test", author: "Shohman", version: "1.0.0" });
const ctx = await buildContext({ platform: "fabric", mc, ident, options: {} });
fs.rmSync(out, { recursive: true, force: true });
const files = [
  ...ctx.buildFiles,
  {
    path: ident.mainPath,
    content: `package ${ident.pkg};

import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.minecraft.server.command.CommandManager;
import net.minecraft.text.Text;

public final class ${ident.className} implements ModInitializer {
    @Override
    public void onInitialize() {
        CommandRegistrationCallback.EVENT.register((dispatcher, registry, env) ->
            dispatcher.register(CommandManager.literal("smoke").executes(c -> {
                c.getSource().sendFeedback(() -> Text.literal("ok"), false);
                return 1;
            })));
    }
}
`,
  },
  {
    path: "src/main/resources/fabric.mod.json",
    content: JSON.stringify({ schemaVersion: 1, id: ident.id, version: "${version}", name: "Smoke", environment: "*", entrypoints: { main: [`${ident.pkg}.${ident.className}`] }, depends: { fabricloader: "*", "fabric-api": "*", minecraft: `~${mc}` } }, null, 2),
  },
];
for (const f of files) {
  fs.mkdirSync(path.dirname(path.join(out, f.path)), { recursive: true });
  fs.writeFileSync(path.join(out, f.path), f.content);
}
console.log(JSON.stringify(ctx.versions));
console.log(ctx.buildFiles.find((f) => f.path === "gradle.properties").content);
