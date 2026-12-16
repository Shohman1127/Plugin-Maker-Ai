# Plugin Maker AI

Describe a Minecraft plugin or mod, and the site builds the whole project: Paper, Spigot, Fabric or Velocity.

## Two ways it can generate

- **Built-in engine (default, no AI needed).** Recognises features in the description (heal, homes, spawn, back, tpa, warps, kits, lifesteal, economy, combat tag, custom ability items, double drops, join messages, announcements, stats & scoreboard, bounties, death chests, staff chat, and lobby/staff chat/announcements on Velocity), reads the numbers (cooldowns, limits, chances, item names and abilities) and assembles tested Java modules that compile against Paper, Spigot and Velocity. Anything outside its library is listed under "Not built". Templates live in `lib/engine/templates/`; the feature catalog is `lib/engine/catalog.js`.
- **An AI model (optional).** If `AI_BASE_URL` and `AI_MODEL` are set, the AI pipeline below is used instead and can attempt anything.

## Accounts

Set `DATABASE_URL` to a Postgres connection string to turn on sign-in. Signed-in users get projects saved to their account with a version for every generation and change, and their option defaults sync across devices. Without it, projects are kept in the browser only.

## How a generation works

1. **Plan**: the AI writes a spec covering features, commands, permissions, config defaults and classes.
2. **Write**: it writes every source and resource file. The server writes the build files (`pom.xml`, or Gradle files for Fabric) itself, so they're always correct. For Fabric, the server looks up the current Loader, Fabric API, Yarn and Loom versions from fabricmc.net.
3. **Review**: automatic checks catch a wrong main class, package/folder mismatches, undeclared commands, missing entrypoints, and TODOs. The AI then fixes those and reviews the whole project.
4. **Compile** (optional): Maven builds the project. If it fails, the AI fixes the errors, up to `BUILD_ATTEMPTS` times. Visitors can then download the finished `.jar`.

After that, visitors can ask for changes, and the AI edits only the files involved.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `AI_BASE_URL` | none (required) | OpenAI-compatible endpoint, e.g. `https://your-ai-host/v1` |
| `AI_MODEL` | none (required) | Model name on that endpoint |
| `AI_API_KEY` | empty | Bearer key, if your endpoint needs one |
| `AI_MAX_TOKENS` | `16000` | Max tokens per call (long outputs auto-continue) |
| `AI_TEMPERATURE` | `0.2` | Default creativity (visitors can change it) |
| `AI_TIMEOUT_MS` | `900000` | Max time for one AI call |
| `REVIEW_PASS` | `true` | Set `false` to skip the full AI review |
| `BUILD_CHECK` | `false` | Set `true` to compile Paper/Spigot/Velocity projects and return jars |
| `BUILD_ATTEMPTS` | `3` | Compile-and-fix rounds |
| `PORT` | `3000` | Set by most hosts |
| `DATABASE_URL` | none | Postgres connection string; enables accounts |
| `DATABASE_SSL` | `false` | Set `true` when using an external connection string that needs SSL |

`BUILD_CHECK` runs Maven inside the server, so give it at least 1 GB of RAM. On Render, that means the Starter plan or higher.

## Run locally

```
npm install
AI_BASE_URL=http://localhost:11434/v1 AI_MODEL=qwen2.5-coder:32b npm start
```

Tests:
- `node test/engine-compile.mjs`: generates projects with the engine and compiles them with Maven.
- `PG_MEM=1 PORT=3996 node server.js` then `node test/accounts.mjs`: engine + accounts end to end with an in-memory database.
- `node test/mock-ai.mjs` + `AI_BASE_URL=http://localhost:4010/v1 AI_MODEL=mock`: the AI pipeline against a fake AI.
