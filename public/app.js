/* Plugin Maker AI — front end */
(() => {
  "use strict";

  // ---------------- data ----------------
  const PLATFORMS = [
    { id: "paper", name: "Paper", desc: "Modern server plugins", color: "#2f6fea", letter: "P" },
    { id: "spigot", name: "Spigot", desc: "Widest server support", color: "#e8892b", letter: "S" },
    { id: "fabric", name: "Fabric", desc: "Mods, server or client", color: "#8a6d4b", letter: "F" },
    { id: "velocity", name: "Velocity", desc: "Proxy network plugins", color: "#1aa5c0", letter: "V" },
  ];
  const MC_VERSIONS = ["1.21.11", "1.21.10", "1.21.8", "1.21.5", "1.21.4", "1.21.1", "1.20.6", "1.20.4", "1.20.1", "1.19.4", "1.18.2"];
  const COLORS = {
    green: "#55FF55", dark_green: "#00AA00", aqua: "#55FFFF", dark_aqua: "#00AAAA", blue: "#5555FF",
    dark_blue: "#0000AA", light_purple: "#FF55FF", dark_purple: "#AA00AA", gold: "#FFAA00", yellow: "#FFFF55",
    red: "#FF5555", dark_red: "#AA0000", white: "#FFFFFF", gray: "#AAAAAA", dark_gray: "#555555",
  };
  const DEFAULT_OPTIONS = {
    complexity: "standard", feedback: "actionbar", comments: "some", persistence: "none",
    environment: "server", defaultPermission: "everyone", primaryColor: "green", accentColor: "gold",
    language: "English", prefix: "", permissionPrefix: "", extra: "", temperature: 0.2,
    effects: true, config: true, reloadCommand: true, guis: false, debug: false, bedrock: false,
    review: true, compile: true,
  };
  const TEMPLATES = [
    { cat: "Utility", platform: "paper", name: "Heal Plus", title: "Heal with cooldown", text: "A /heal command that fully heals the player, feeds them and clears negative potion effects. 60 second cooldown per player shown live. /heal <player> heals someone else (healplus.others). Players with healplus.bypass skip the cooldown. Level-up sound and heart particles on heal." },
    { cat: "Utility", platform: "paper", name: "Homes", title: "Homes & teleports", text: "Players can /sethome <name>, /home <name>, /delhome <name> and /homes (clickable list). Max homes from permissions homes.limit.<n> (default 3). 3 second warmup that cancels if the player moves or takes damage, with a countdown. Homes saved per player and survive restarts." },
    { cat: "Utility", platform: "paper", name: "Back", title: "/back after death", text: "/back teleports the player to where they last died or last teleported from. 30 second cooldown, 3 second warmup cancelled by movement. Shows death coordinates in chat when the player dies, clickable to run /back." },
    { cat: "SMP", platform: "paper", name: "Lifesteal", title: "Lifesteal SMP", text: "Lifesteal: killing a player takes one heart from them and gives it to the killer. Max 20 hearts, min 1. Dying at 1 heart bans the player for 24 hours (configurable). /withdraw <amount> turns hearts into Heart items (nether star with a custom name and persistent data tag) that can be right-clicked to gain a heart. Admin: /lifesteal sethearts|addhearts|reset <player> [amount]." },
    { cat: "SMP", platform: "paper", name: "Trust Claims", title: "Simple land claims", text: "Players claim chunks with /claim and unclaim with /unclaim. Max 16 chunks per player (configurable). Others can't break, place, open containers or hurt animals in claimed chunks unless trusted with /trust <player>. Shows an action bar message when entering a claim with the owner's name. /claims lists them." },
    { cat: "SMP", platform: "paper", name: "Bounties", title: "Player bounties", text: "Players place bounties on others with /bounty <player> <amount of diamonds> (diamonds are taken from the inventory). Killing a player with a bounty pays the total to the killer and broadcasts it. /bounties shows the top 10 bounties in a GUI with player heads." },
    { cat: "Combat", platform: "paper", name: "Combat Tag", title: "Combat logging", text: "When a player hits or is hit by another player they are tagged for 15 seconds (boss bar countdown). Tagged players can't use /spawn, /home, /tpa or ender pearls (configurable list). Logging out while tagged kills the player and drops their items. Tag clears on death." },
    { cat: "Items", platform: "paper", name: "Mythic Weapons", title: "Custom weapons with abilities", text: "Five custom weapons given with /mweapons give <player> <weapon>: Frost Blade (right-click: slows and freezes nearby enemies for 3s, 20s cooldown), Thunder Axe (lightning on the target every 5th hit), Void Bow (arrows teleport the shooter to where they land, 10s cooldown), Blaze Scythe (sets enemies on fire and heals 1 heart per hit while burning), Wind Spear (right-click dash forward 8 blocks, 8s cooldown). Weapons use custom names, lore and persistent data tags; abilities have particles and sounds." },
    { cat: "Items", platform: "paper", name: "Backpacks", title: "Backpacks", text: "Craftable backpack item (leather + chest recipe) that opens a 27-slot storage when right-clicked. Contents are saved per backpack (UUID in persistent data) and survive restarts. Prevent putting a backpack inside a backpack. Upgraded version with 54 slots crafted with a backpack + diamonds." },
    { cat: "Minigames", platform: "paper", name: "Spleef", title: "Spleef arena", text: "Spleef minigame: admins set an arena region and lobby with /spleef setup. Players join with /spleef join; game starts at 2+ players after a 10s countdown. Players get a shovel that instantly breaks snow; last player standing wins. Arena floor regenerates after each round. Scoreboard shows players left." },
    { cat: "Minigames", platform: "paper", name: "Parkour", title: "Parkour courses", text: "Parkour courses with start, checkpoints and finish pressure plates set by admins. Tracks each player's time with an action bar timer, saves personal bests and shows a top 10 leaderboard with /parkour top <course>. Falling into the void or lava sends players to the last checkpoint." },
    { cat: "Economy", platform: "paper", name: "Coins", title: "Simple economy", text: "A coin economy: /balance, /pay <player> <amount>, /baltop (top 10). Admin /eco give|take|set <player> <amount>. Players earn coins for killing mobs (configurable per mob type). Balances saved and survive restarts." },
    { cat: "Economy", platform: "paper", name: "Shop GUI", title: "Server shop", text: "A /shop GUI with categories (Blocks, Food, Tools, Redstone). Prices configurable per item. Left-click buys 1, shift-click buys 64. Sell items with /sell hand or /sell all. Uses an internal coin balance shown in the GUI title." },
    { cat: "Fabric", platform: "fabric", name: "Double Ores", title: "Fabric: double ore drops", text: "Server-side Fabric mod: when a player mines an ore with a pickaxe there's a configurable 25% chance of double drops, with a small particle burst and sound. /doubleores chance <0-100> for ops changes it live and saves it to the config." },
    { cat: "Fabric", platform: "fabric", name: "Grave Stones", title: "Fabric: graves", text: "Server-side Fabric mod: when a player dies, their items go into a chest at the death location instead of dropping. Only the owner can open it for the first 10 minutes. The player gets a message with the coordinates. Works in the Nether and End; never replaces bedrock or other block entities." },
    { cat: "Fabric", platform: "fabric", name: "Mob Bounty", title: "Fabric: daily mob hunt", text: "Server-side Fabric mod: every real day a random hostile mob type becomes the 'Hunt Target'. Killing it gives XP and emeralds (configurable). /hunt shows today's target and the player's kills; /hunt top shows the leaderboard." },
    { cat: "Proxy", platform: "velocity", name: "Lobby Command", title: "Velocity: /lobby", text: "/lobby and /hub send the player to the server named 'lobby' (configurable). Shows a message if already there or if the lobby is offline." },
    { cat: "Proxy", platform: "velocity", name: "Staff Chat", title: "Velocity: staff chat", text: "/sc <message> sends a message to all staff (staffchat.use) across every server on the network, showing which server the sender is on. /sc toggle makes all your chat go to staff chat. Staff get notified when other staff join or leave the network." },
  ];
  const REFINE_CHIPS = [
    "Make every number configurable",
    "Add tab completion everywhere",
    "Add a reload command",
    "Add an admin GUI menu",
    "Add sounds and particles",
    "Translate all messages to Japanese",
    "Save data across restarts",
    "Add a help subcommand",
  ];
  const STAGES = [
    { id: "plan", name: "Plan" },
    { id: "write", name: "Write" },
    { id: "review", name: "Review" },
    { id: "build", name: "Compile" },
  ];

  // ---------------- helpers ----------------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };

  function toast(msg, kind = "ok", ms = 3200) {
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    el.textContent = msg;
    $("#toasts").appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  function md(src) {
    const lines = String(src || "").split("\n");
    let html = "";
    let list = null;
    let inCode = false;
    let code = [];
    const inline = (s) => esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const line of lines) {
      if (/^\s*```/.test(line)) {
        if (inCode) { html += `<pre><code>${esc(code.join("\n"))}</code></pre>`; code = []; inCode = false; }
        else { closeList(); inCode = true; }
        continue;
      }
      if (inCode) { code.push(line); continue; }
      let m;
      if ((m = line.match(/^(#{1,4})\s+(.*)/))) { closeList(); html += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; }
      else if ((m = line.match(/^\s*[-*+]\s+(.*)/))) { if (list !== "ul") { closeList(); html += "<ul>"; list = "ul"; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== "ol") { closeList(); html += "<ol>"; list = "ol"; } html += `<li>${inline(m[1])}</li>`; }
      else if (!line.trim()) closeList();
      else { closeList(); html += `<p>${inline(line)}</p>`; }
    }
    if (inCode) html += `<pre><code>${esc(code.join("\n"))}</code></pre>`;
    closeList();
    return html || "<p class='muted'>Nothing here.</p>";
  }

  function langFor(path) {
    const ext = path.split(".").pop().toLowerCase();
    return { java: "java", xml: "xml", json: "json", yml: "yaml", yaml: "yaml", gradle: "groovy", properties: "ini", md: "markdown", toml: "ini", txt: "plaintext" }[ext] || "plaintext";
  }

  function slugClass(name) {
    const words = String(name || "").replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/).filter(Boolean);
    let c = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("") || "GeneratedPlugin";
    if (/^\d/.test(c)) c = "P" + c;
    return c.slice(0, 40);
  }

  function download(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------------- state ----------------
  const state = {
    platform: store.get("pm.platform", "paper"),
    options: { ...DEFAULT_OPTIONS, ...store.get("pm.defaults", {}) },
    serverConfig: null,
    project: null,
    selected: null,
    running: null,
    fontSize: store.get("pm.font", 13),
    wrap: store.get("pm.wrap", false),
    collapsed: new Set(),
  };

  // ---------------- theme ----------------
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    $("#hl-theme").href = `https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/${t === "light" ? "github" : "github-dark"}.min.css`;
    store.set("pm.theme", t);
  }
  applyTheme(store.get("pm.theme", window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark"));
  $("#theme-btn").onclick = () => applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");

  // ---------------- server config ----------------
  async function loadConfig() {
    try {
      const res = await fetch("/api/config");
      const cfg = await res.json();
      state.serverConfig = cfg;
      const pill = $("#ai-pill");
      pill.classList.add("ok");
      $("#ai-pill-text").textContent = cfg.aiConfigured ? `AI online${cfg.model ? ` · ${cfg.model}` : ""}` : "Built-in engine";
      $("#build-pill").textContent = `Compile check: ${cfg.buildCheck ? "on" : "off"}`;
      const compile = $("#opt-compile");
      compile.disabled = !cfg.buildCheck;
      compile.closest(".toggle").title = cfg.buildCheck ? "" : "The server owner hasn't enabled compiling";
      applyEngineMode();
      renderPlatforms();
      if (cfg.accounts) initAccount();
    } catch {
      $("#ai-pill-text").textContent = "Server unreachable";
      $("#ai-pill").classList.add("bad");
    }
  }

  // ---------------- builder UI ----------------
  function renderPlatforms() {
    $("#platforms").innerHTML = PLATFORMS.map((p) => `
      <button type="button" class="platform ${p.id === state.platform ? "active" : ""} ${engineBlocked(p.id) ? "unavailable" : ""}" data-platform="${p.id}" role="radio" aria-checked="${p.id === state.platform}">
        <span class="p-icon" style="background:${p.color}">${p.letter}</span>
        <span><span class="p-name">${p.name}</span><br><span class="p-desc">${p.desc}</span>${engineBlocked(p.id) ? `<span class="p-flag">Not in the built-in engine yet</span>` : ""}</span>
      </button>`).join("");
    $$(".fabric-only").forEach((el) => el.classList.toggle("hidden", state.platform !== "fabric"));
    $("#mc").disabled = state.platform === "velocity";
    $("#mc").title = state.platform === "velocity" ? "Velocity plugins work across Minecraft versions" : "";
    updateIdentity();
    updateSummary();
  }
  $("#platforms").addEventListener("click", (e) => {
    const b = e.target.closest("[data-platform]");
    if (!b) return;
    if (engineBlocked(b.dataset.platform)) {
      toast("Fabric isn't in the built-in engine yet. Paper and Spigot have the most features.", "warn");
      return;
    }
    state.platform = b.dataset.platform;
    store.set("pm.platform", state.platform);
    renderPlatforms();
    applyEngineMode();
  });

  $("#mc-list").innerHTML = MC_VERSIONS.map((v) => `<option value="${v}">`).join("");

  function updateIdentity() {
    const cls = slugClass($("#name").value || "My Plugin");
    const author = ($("#author").value || "example").toLowerCase().replace(/[^a-z0-9]+/g, "") || "example";
    const pkg = `com.${author}.${cls.toLowerCase()}`;
    const target = state.platform === "fabric" ? `${cls.toLowerCase()}-${$("#version").value || "1.0.0"}.jar` : `${cls}-${$("#version").value || "1.0.0"}.jar`;
    $("#identity").innerHTML = `<span>package <b>${esc(pkg)}</b></span><span>main class <b>${esc(cls)}</b></span><span>output <b>${esc(target)}</b></span>`;
  }
  ["#name", "#author", "#version"].forEach((s) => $(s).addEventListener("input", updateIdentity));

  function updateDescMeta() {
    const v = $("#desc").value;
    $("#desc-count").textContent = `${v.length} / 6000`;
    const q = $("#desc-quality");
    const words = v.trim().split(/\s+/).filter(Boolean).length;
    if (!v.trim()) { q.textContent = ""; q.className = "quality"; }
    else if (words < 12) { q.textContent = "Add more detail for a better result"; q.className = "quality low"; }
    else if (words < 35) { q.textContent = "Good. Numbers and commands help even more"; q.className = "quality"; }
    else { q.textContent = "Great detail"; q.className = "quality good"; }
  }
  $("#desc").addEventListener("input", updateDescMeta);

  $("#quick-examples").innerHTML = TEMPLATES.filter((t, i) => [0, 3, 7, 13, 16].includes(i))
    .map((t) => `<button type="button" class="chip" data-tpl="${TEMPLATES.indexOf(t)}">${esc(t.title)}</button>`).join("");
  $("#quick-examples").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tpl]");
    if (b) useTemplate(TEMPLATES[+b.dataset.tpl]);
  });
  $$("[data-add]").forEach((b) => b.addEventListener("click", () => {
    const d = $("#desc");
    d.value = (d.value.trim() ? d.value.trim() + " " : "") + b.dataset.add;
    updateDescMeta();
    d.focus();
  }));

  function useTemplate(t) {
    state.platform = engineBlocked(t.platform) ? "paper" : t.platform;
    if (state.platform !== t.platform) toast("Fabric isn't in the built-in engine yet, so this template uses Paper.", "warn");
    store.set("pm.platform", state.platform);
    applyEngineMode();
    $("#name").value = t.name;
    $("#desc").value = t.text;
    renderPlatforms();
    updateDescMeta();
    closeAll();
    toast(`Loaded template: ${t.title}`);
  }

  // ---------------- options ----------------
  function renderSwatches() {
    $$(".swatches").forEach((wrap) => {
      const key = wrap.dataset.opt;
      wrap.innerHTML = Object.entries(COLORS).map(([name, hex]) =>
        `<button type="button" class="swatch ${state.options[key] === name ? "active" : ""}" data-v="${name}" title="${name.replace("_", " ")}" style="background:${hex}"></button>`).join("");
    });
  }
  function syncOptionsUI() {
    const o = state.options;
    $$(".seg[data-opt]").forEach((seg) => $$("button", seg).forEach((b) => b.classList.toggle("active", b.dataset.v === o[seg.dataset.opt])));
    renderSwatches();
    $("#opt-language").value = o.language;
    $("#opt-prefix").value = o.prefix;
    $("#opt-permprefix").value = o.permissionPrefix;
    $("#opt-extra").value = o.extra;
    $("#opt-temp").value = o.temperature;
    $("#temp-val").textContent = Number(o.temperature).toFixed(2);
    const toggles = { effects: "#opt-effects", config: "#opt-config", reloadCommand: "#opt-reload", guis: "#opt-guis", debug: "#opt-debug", bedrock: "#opt-bedrock", review: "#opt-review", compile: "#opt-compile" };
    for (const [k, s] of Object.entries(toggles)) $(s).checked = !!o[k];
    $("#opt-reload").disabled = !o.config;
    updatePreview();
    updateSummary();
  }
  function readOptionsUI() {
    const o = state.options;
    o.language = $("#opt-language").value;
    o.prefix = $("#opt-prefix").value;
    o.permissionPrefix = $("#opt-permprefix").value;
    o.extra = $("#opt-extra").value;
    o.temperature = Number($("#opt-temp").value);
    o.effects = $("#opt-effects").checked;
    o.config = $("#opt-config").checked;
    o.reloadCommand = $("#opt-reload").checked;
    o.guis = $("#opt-guis").checked;
    o.debug = $("#opt-debug").checked;
    o.bedrock = $("#opt-bedrock").checked;
    o.review = $("#opt-review").checked;
    o.compile = $("#opt-compile").checked;
  }
  $(".options").addEventListener("click", (e) => {
    const b = e.target.closest(".seg[data-opt] button, .swatches .swatch");
    if (!b) return;
    const key = b.parentElement.dataset.opt;
    state.options[key] = b.dataset.v;
    syncOptionsUI();
  });
  $(".options").addEventListener("input", () => { readOptionsUI(); syncOptionsUI(); });
  $(".options").addEventListener("change", () => { readOptionsUI(); syncOptionsUI(); });
  $("#save-defaults").onclick = async () => {
    readOptionsUI();
    store.set("pm.defaults", state.options);
    if (state.user) {
      try {
        await api("PUT", "/api/auth/settings", { settings: { options: state.options, author: $("#author").value.trim() } });
        state.user.settings = { options: { ...state.options }, author: $("#author").value.trim() };
        toast("Saved as your defaults on every device");
        return;
      } catch (err) {
        toast(`Saved on this device only: ${err.message}`, "warn");
        return;
      }
    }
    toast("Saved these options as your defaults on this device");
  };
  $("#reset-options").onclick = () => { state.options = { ...DEFAULT_OPTIONS }; store.set("pm.defaults", {}); syncOptionsUI(); toast("Options reset"); };

  function updatePreview() {
    const o = state.options;
    const p = COLORS[o.primaryColor];
    const a = COLORS[o.accentColor];
    const prefix = o.prefix ? `<span style="color:${a}">${esc(o.prefix)}</span>` : "";
    $("#msg-preview").innerHTML = `${prefix}<span style="color:${p}">You were healed! </span><span style="color:${a}">Cooldown: 60s</span>`;
  }

  function updateSummary() {
    const o = state.options;
    const p = PLATFORMS.find((x) => x.id === state.platform);
    const bits = [
      p.name,
      state.platform === "velocity" ? "any MC" : `MC ${$("#mc").value || "?"}`,
      { simple: "Simple", standard: "Standard", advanced: "Advanced" }[o.complexity],
      o.language,
      o.config ? "Config" : "No config",
      o.persistence !== "none" ? `Saves ${o.persistence.toUpperCase()}` : null,
      o.guis ? "GUIs" : null,
      state.serverConfig?.engine ? "Built-in engine" : o.review ? "AI review" : null,
      o.compile && state.serverConfig?.buildCheck && state.platform !== "fabric" ? "Compiled" : null,
    ].filter(Boolean);
    $("#summary-chips").innerHTML = bits.map((b) => `<span>${esc(b)}</span>`).join("");
  }
  $("#mc").addEventListener("input", updateSummary);

  // ---------------- streaming ----------------
  async function stream(url, body, onEvent, signal) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    const type = res.headers.get("content-type") || "";
    if (!type.includes("text/event-stream")) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = chunk.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        if (data) onEvent(JSON.parse(data));
      }
    }
  }

  // ---------------- progress UI ----------------
  function startProgress(title, stageIds) {
    $("#empty").classList.add("hidden");
    $("#progress").classList.remove("hidden");
    $("#progress-title").textContent = title;
    $("#chars").textContent = "0";
    $("#bar-fill").style.width = "3%";
    $("#stages").innerHTML = STAGES.map((s) => `
      <li data-stage="${s.id}" class="${stageIds.includes(s.id) ? "" : "skipped"}">
        <span class="s-name"><span class="s-icon"></span>${s.name}</span>
        <span class="s-detail">${stageIds.includes(s.id) ? "Waiting" : "Not needed"}</span>
      </li>`).join("");
    const started = Date.now();
    clearInterval(state.timer);
    state.timer = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      $("#elapsed").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }, 500);
  }
  function setStage(id, status, detail) {
    const li = $(`#stages [data-stage="${id}"]`);
    if (!li) return;
    li.className = status;
    if (detail) $(".s-detail", li).textContent = detail;
    const done = $$("#stages li").filter((l) => ["done", "skipped", "failed"].includes(l.className)).length;
    const active = $$("#stages li.active").length;
    $("#bar-fill").style.width = `${Math.min(100, ((done + active * 0.4) / STAGES.length) * 100)}%`;
  }
  function stopProgress() {
    clearInterval(state.timer);
    $("#progress").classList.add("hidden");
  }

  function setBusy(busy) {
    $("#go").disabled = busy;
    $("#refine-go").disabled = busy;
    $("#go span").textContent = busy ? "Working…" : "Generate project";
  }

  // ---------------- run ----------------
  function requestBase() {
    readOptionsUI();
    return {
      platform: state.platform,
      mcVersion: state.platform === "velocity" ? ($("#mc").value || "1.21.11") : $("#mc").value.trim(),
      name: $("#name").value.trim() || "My Plugin",
      author: $("#author").value.trim(),
      version: $("#version").value.trim() || "1.0.0",
      summary: $("#summary").value.trim(),
      options: { ...state.options },
    };
  }

  async function run(url, body, title, stageIds, onResult) {
    if (state.running) return;
    const ac = new AbortController();
    state.running = ac;
    setBusy(true);
    startProgress(title, stageIds);
    let chars = 0;
    let meta = null;
    let plan = null;
    const logs = [];
    try {
      await stream(url, body, (ev) => {
        if (ev.type === "stage") setStage(ev.id, ev.status, ev.detail);
        else if (ev.type === "progress") { chars = Math.max(chars, ev.chars); $("#chars").textContent = ev.chars.toLocaleString(); }
        else if (ev.type === "meta") meta = ev;
        else if (ev.type === "plan") plan = ev.text;
        else if (ev.type === "log") logs.push(ev.text);
        else if (ev.type === "error") throw new Error(ev.message);
        else if (ev.type === "result") onResult(ev.project, { meta, plan, logs });
      }, ac.signal);
    } catch (err) {
      if (ac.signal.aborted) toast("Cancelled", "warn");
      else toast(err.message || "Something went wrong", "error", 7000);
      if (!state.project) $("#empty").classList.remove("hidden");
    } finally {
      state.running = null;
      setBusy(false);
      stopProgress();
    }
  }

  $("#form").addEventListener("submit", (e) => {
    e.preventDefault();
    generate();
  });

  function generate() {
    const body = requestBase();
    body.description = $("#desc").value.trim();
    if (body.description.length < 15) { toast("Describe what it should do first (at least a sentence).", "warn"); $("#desc").focus(); return; }
    if (engineBlocked(state.platform)) { toast("Pick Paper, Spigot or Velocity for the built-in engine.", "warn"); return; }
    if (state.platform !== "velocity" && !/^\d+\.\d+(\.\d+)?$/.test(body.mcVersion)) { toast("Enter a Minecraft version like 1.21.11", "warn"); $("#mc").focus(); return; }
    const stages = ["plan", "write", "review", "build"];
    run("/api/generate", body, `Building ${body.name}`, stages, (project, extra) => {
      showProject({
        ...project,
        request: body,
        description: body.description,
        identity: extra.meta?.identity,
        logs: extra.logs,
        lastEdit: null,
        history: [],
        createdAt: Date.now(),
      }, true, "Generated");
    });
  }

  $("#refine").addEventListener("submit", (e) => {
    e.preventDefault();
    refine();
  });

  function refine(text) {
    const p = state.project;
    if (!p) return;
    const instruction = (text ?? $("#refine-text").value).trim();
    if (instruction.length < 3) { toast("Describe the change you want.", "warn"); return; }
    const body = {
      ...p.request,
      options: { ...p.request.options, ...requestBase().options },
      instruction,
      files: p.files,
      plan: p.plan || "",
      description: p.description || "",
      history: p.history || [],
    };
    const engine = !!state.serverConfig?.engine;
    run("/api/refine", body, "Applying your change", engine ? ["plan", "write", "review", "build"] : ["write", "review", "build"], (project, extra) => {
      $("#refine-text").value = "";
      const next = {
        ...p,
        ...project,
        plan: engine ? project.plan : p.plan,
        notes: project.notes || p.notes,
        logs: extra.logs,
        history: [...(p.history || []), instruction],
      };
      next.lastEdit = makeEdit(p.files, next.files, instruction);
      showProject(next, true, `Change: ${instruction}`.slice(0, 190));
      toast(`Updated ${project.changed.length} file(s)${project.deleted?.length ? `, removed ${project.deleted.length}` : ""}`);
    });
  }

  $("#refine-chips").innerHTML = REFINE_CHIPS.map((c) => `<button type="button" class="chip small" data-refine="${esc(c)}">${esc(c)}</button>`).join("");
  $("#refine-chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-refine]");
    if (b) { $("#refine-text").value = b.dataset.refine; $("#refine-text").focus(); }
  });

  $("#cancel").onclick = () => state.running?.abort();

  // ---------------- result UI ----------------
  function showProject(project, save, label) {
    state.project = project;
    $("#empty").classList.add("hidden");
    $("#result").classList.remove("hidden");

    const req = project.request;
    const ident = project.identity || {};
    const plat = PLATFORMS.find((p) => p.id === req.platform);
    $("#r-title").textContent = ident.displayName || req.name;
    const build = project.build || { status: "skipped" };
    const buildBadge = {
      passed: `<span class="badge ok">✓ Compiled${build.attempts > 1 ? ` after ${build.attempts} tries` : ""}</span>`,
      failed: `<span class="badge bad">✕ Compile errors</span>`,
      skipped: `<span class="badge" title="${esc(build.reason || "")}">Not compiled</span>`,
    }[build.status] || "";
    $("#r-badges").innerHTML = `
      <span class="badge">${plat?.name || req.platform}</span>
      ${req.platform !== "velocity" ? `<span class="badge">MC ${esc(req.mcVersion)}</span>` : ""}
      <span class="badge">v${esc(req.version)}</span>
      <span class="badge">${project.files.length} files</span>
      ${buildBadge}
      ${project.changed?.length ? `<span class="badge warn">${project.changed.length} changed</span>` : ""}`;

    $("#dl-jar").classList.toggle("hidden", !(build.status === "passed" && build.jar));
    $("#file-count").textContent = project.files.length;
    $("#plan").innerHTML = md(project.plan);
    $("#notes").innerHTML = md(project.notes) + (project.history?.length
      ? `<h3>Changes applied</h3><ol>${project.history.map((h) => `<li>${esc(h)}</li>`).join("")}</ol>` : "");
    $("#log").textContent = [...(project.logs || []), build.log].filter(Boolean).join("\n\n") || "No build output. Compile check was skipped" + (build.reason ? `: ${build.reason}.` : ".");
    renderInfo(project);

    const first = project.changed?.[0]
      || project.files.find((f) => f.path === ident.mainPath)?.path
      || project.files.find((f) => f.path.endsWith(".java"))?.path
      || project.files[0]?.path;
    state.selected = project.files.some((f) => f.path === state.selected) && !project.changed?.length ? state.selected : first;
    renderTree();
    renderFile();
    switchTab(project.lastEdit?.files?.length && project.changed?.length ? "changes" : "files");
    renderDiffs(project);
    renderSaveState();
    if (save) {
      saveHistory(project);
      cloudSave(project, label || "Saved");
    }
    if (window.innerWidth < 1100) $("#result").scrollIntoView({ behavior: "smooth" });
  }

  function renderInfo(project) {
    const req = project.request;
    const v = project.versions || {};
    const ident = project.identity || {};
    const lines = project.files.reduce((n, f) => n + f.content.split("\n").length, 0);
    const items = [
      ["Platform", PLATFORMS.find((p) => p.id === req.platform)?.name],
      ["Minecraft", req.mcVersion],
      ["Java", v.java],
      ["API", v.api],
      ["Mappings", v.mappings],
      ["Fabric Loom", v.loom],
      ["Version lookup", v.lookup],
      ["Package", ident.pkg],
      ["Main class", ident.className],
      ["Files", project.files.length],
      ["Lines of code", lines.toLocaleString()],
      ["Created", new Date(project.createdAt || Date.now()).toLocaleString()],
    ].filter(([, val]) => val !== undefined && val !== null && val !== "");
    $("#info").innerHTML = items.map(([k, val]) => `<div><small>${esc(k)}</small><b>${esc(val)}</b></div>`).join("") +
      (req.platform === "fabric" ? `<div style="grid-column:1/-1"><small>Building Fabric mods</small><b style="font-family:inherit">Run <code>gradle wrapper</code> once (or copy gradlew from the Fabric template), then <code>./gradlew build</code>. The jar appears in build/libs.</b></div>` :
        `<div style="grid-column:1/-1"><small>Building</small><b style="font-family:inherit">Run <code>mvn package</code>. The jar appears in target/.</b></div>`);
  }

  function buildTree(files) {
    const root = { name: "", dirs: new Map(), files: [] };
    for (const f of files) {
      const parts = f.path.split("/");
      let node = root;
      for (const part of parts.slice(0, -1)) {
        if (!node.dirs.has(part)) node.dirs.set(part, { name: part, dirs: new Map(), files: [] });
        node = node.dirs.get(part);
      }
      node.files.push(f);
    }
    return root;
  }

  function renderTree() {
    const p = state.project;
    const q = $("#tree-search").value.trim().toLowerCase();
    const files = p.files.filter((f) => !q || f.path.toLowerCase().includes(q));
    const changed = new Set(p.changed || []);
    const lockedPaths = new Set(["pom.xml", "build.gradle", "settings.gradle", "gradle.properties"]);
    const fileHtml = (f, depth) => {
      const name = f.path.split("/").pop();
      const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
      return `<button class="file ${f.path === state.selected ? "active" : ""}" data-path="${esc(f.path)}" style="padding-left:${6 + depth * 12}px" title="${esc(f.path)}">
        <span class="ext ${ext}">${esc(ext.slice(0, 4) || "file")}</span>${esc(name)}
        ${changed.has(f.path) ? `<span class="changed-dot" title="Changed in the last edit"></span>` : lockedPaths.has(f.path) ? `<span class="lock" title="Managed by the server">auto</span>` : ""}
      </button>`;
    };
    const walk = (node, depth, prefix) => {
      let html = "";
      for (const dir of [...node.dirs.values()].sort((a, b) => a.name.localeCompare(b.name))) {
        // compact single-child chains like src/main/java/com/x
        let d = dir;
        let label = d.name;
        while (d.files.length === 0 && d.dirs.size === 1) {
          d = [...d.dirs.values()][0];
          label += "/" + d.name;
        }
        const key = prefix + label;
        const closed = state.collapsed.has(key) && !q;
        html += `<div class="dir ${closed ? "closed" : ""}" data-dir="${esc(key)}" style="padding-left:${6 + depth * 12}px"><span class="caret">▾</span>${esc(label)}</div>`;
        if (!closed) html += walk(d, depth + 1, key + "/");
      }
      for (const f of node.files.sort((a, b) => a.path.localeCompare(b.path))) html += fileHtml(f, depth);
      return html;
    };
    $("#tree").innerHTML = files.length ? walk(buildTree(files), 0, "") : `<div class="h-empty">No files match</div>`;
    const lines = p.files.reduce((n, f) => n + f.content.split("\n").length, 0);
    const javaCount = p.files.filter((f) => f.path.endsWith(".java")).length;
    $("#tree-stats").textContent = `${p.files.length} files · ${javaCount} classes · ${lines.toLocaleString()} lines`;
  }

  $("#tree").addEventListener("click", (e) => {
    const f = e.target.closest(".file");
    if (f) { state.selected = f.dataset.path; renderTree(); renderFile(); return; }
    const d = e.target.closest(".dir");
    if (d) {
      const k = d.dataset.dir;
      state.collapsed.has(k) ? state.collapsed.delete(k) : state.collapsed.add(k);
      renderTree();
    }
  });
  $("#tree-search").addEventListener("input", renderTree);

  function renderFile() {
    const file = state.project?.files.find((f) => f.path === state.selected);
    const codeEl = $("#code");
    if (!file) { codeEl.textContent = ""; $("#gutter").textContent = ""; $("#v-path").textContent = ""; return; }
    $("#v-path").textContent = file.path;
    const content = file.content.replace(/\n$/, "");
    const lang = langFor(file.path);
    try {
      codeEl.innerHTML = window.hljs && content.length < 300000
        ? hljs.highlight(content, { language: hljs.getLanguage(lang) ? lang : "plaintext" }).value
        : esc(content);
    } catch {
      codeEl.textContent = content;
    }
    const count = content.split("\n").length;
    $("#gutter").textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
    $("#code-wrap").scrollTop = 0;
  }

  function applyCodePrefs() {
    document.documentElement.style.setProperty("--code-size", `${state.fontSize}px`);
    $("#code-wrap").classList.toggle("wrap", state.wrap);
    $("#wrap").classList.toggle("on", state.wrap);
  }
  $("#font-up").onclick = () => { state.fontSize = Math.min(22, state.fontSize + 1); store.set("pm.font", state.fontSize); applyCodePrefs(); };
  $("#font-down").onclick = () => { state.fontSize = Math.max(10, state.fontSize - 1); store.set("pm.font", state.fontSize); applyCodePrefs(); };
  $("#wrap").onclick = () => { state.wrap = !state.wrap; store.set("pm.wrap", state.wrap); applyCodePrefs(); };
  $("#fullscreen").onclick = () => $(".viewer").classList.toggle("fullscreen");

  $("#copy").onclick = async () => {
    const f = state.project?.files.find((x) => x.path === state.selected);
    if (!f) return;
    try { await navigator.clipboard.writeText(f.content); toast(`Copied ${f.path.split("/").pop()}`); }
    catch { toast("Couldn't copy. Select the text and copy it manually.", "error"); }
  };
  $("#dl-file").onclick = () => {
    const f = state.project?.files.find((x) => x.path === state.selected);
    if (f) download(f.path.split("/").pop(), new Blob([f.content], { type: "text/plain" }));
  };

  function switchTab(name) {
    $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
    $$(".tab-body").forEach((b) => b.classList.toggle("hidden", b.dataset.body !== name));
  }
  $(".tabs").addEventListener("click", (e) => {
    const t = e.target.closest(".tab");
    if (t) switchTab(t.dataset.tab);
  });

  // downloads
  function projectSlug() {
    const p = state.project;
    return (p.identity?.id || slugClass(p.request.name).toLowerCase()) + "-" + (p.request.version || "1.0.0");
  }
  async function downloadZip() {
    const p = state.project;
    if (!p) return;
    if (!window.JSZip) { toast("ZIP library didn't load. Check your connection.", "error"); return; }
    const zip = new JSZip();
    const folder = zip.folder(projectSlug());
    for (const f of p.files) folder.file(f.path, f.content);
    folder.file("README.md", `# ${p.identity?.displayName || p.request.name}\n\n${p.notes || ""}\n\n## Original request\n\n${p.description || ""}\n`);
    const blob = await zip.generateAsync({ type: "blob" });
    download(`${projectSlug()}.zip`, blob);
    toast("ZIP downloaded");
  }
  $("#dl-zip").onclick = downloadZip;
  $("#dl-jar").onclick = () => {
    const b = state.project?.build;
    if (!b?.jar) return;
    const bytes = Uint8Array.from(atob(b.jar), (c) => c.charCodeAt(0));
    download(b.jarName || `${projectSlug()}.jar`, new Blob([bytes], { type: "application/java-archive" }));
  };

  // more menu
  $("#more-btn").onclick = (e) => { e.stopPropagation(); $("#more-menu").classList.toggle("hidden"); };
  document.addEventListener("click", () => $("#more-menu").classList.add("hidden"));
  $("#more-menu").addEventListener("click", async (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    const p = state.project;
    if (!act || !p) return;
    if (act === "copy-all") {
      const text = p.files.map((f) => `// ===== ${f.path} =====\n${f.content}`).join("\n");
      try { await navigator.clipboard.writeText(text); toast("Copied all files"); } catch { toast("Couldn't copy", "error"); }
    } else if (act === "export") {
      const { build, ...rest } = p;
      download(`${projectSlug()}.json`, new Blob([JSON.stringify({ format: "plugin-maker-ai/1", ...rest, build: build ? { ...build, jar: undefined } : null }, null, 2)], { type: "application/json" }));
    } else if (act === "regenerate") {
      loadRequestIntoForm(p);
      generate();
    } else if (act === "new") {
      state.project = null;
      $("#result").classList.add("hidden");
      $("#empty").classList.remove("hidden");
      $("#desc").value = "";
      $("#name").value = "";
      updateDescMeta();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  function loadRequestIntoForm(p) {
    const r = p.request;
    state.platform = r.platform;
    $("#mc").value = r.mcVersion;
    $("#name").value = r.name;
    $("#author").value = r.author || "";
    $("#version").value = r.version || "1.0.0";
    $("#summary").value = r.summary || "";
    $("#desc").value = p.description || "";
    state.options = { ...DEFAULT_OPTIONS, ...r.options };
    renderPlatforms();
    syncOptionsUI();
    updateDescMeta();
  }

  // import
  $("#import-btn").onclick = () => $("#import-file").click();
  $("#import-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.files) || !data.request) throw new Error();
      loadRequestIntoForm(data);
      showProject({ ...data, changed: [] }, true);
      toast("Project imported");
    } catch {
      toast("That file isn't a Plugin Maker AI project export.", "error");
    }
  });

  // ---------------- history ----------------
  function saveHistory(project) {
    const list = store.get("pm.history", []);
    const { serverId, serverVersions, _saveState, _saveError, ...plain } = project;
    const entry = { ...plain, build: project.build ? { ...project.build, jar: undefined } : null };
    const key = project.createdAt;
    const next = [entry, ...list.filter((h) => h.createdAt !== key)].slice(0, 15);
    while (next.length && !store.set("pm.history", next)) next.pop();
    renderHistory();
  }
  function renderHistory() {
    refreshCount();
    if (!$("#history").classList.contains("hidden")) renderDrawer();
  }
  function renderLocalList() {
    const q = $("#drawer-search").value.trim().toLowerCase();
    const list = store.get("pm.history", []);
    const shown = list.map((h, i) => [h, i]).filter(([h]) => !q || `${h.identity?.displayName || h.request?.name} ${h.description}`.toLowerCase().includes(q));
    $("#history-list").innerHTML = shown.length ? shown.map(([h, i]) => `
      <button class="h-item" data-h="${i}">
        <b>${esc(h.identity?.displayName || h.request?.name)}</b>
        <small>${esc(PLATFORMS.find((p) => p.id === h.request?.platform)?.name || "")} · MC ${esc(h.request?.mcVersion)} · ${h.files?.length || 0} files · ${new Date(h.createdAt).toLocaleString()}</small>
        <small>${esc((h.description || "").slice(0, 110))}${(h.description || "").length > 110 ? "…" : ""}</small>
      </button>`).join("") : `<div class="h-empty">${list.length ? "No projects match." : "Projects you generate show up here."}</div>`;
  }
  $("#history-list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-h]");
    if (!b) return;
    const h = store.get("pm.history", [])[+b.dataset.h];
    if (!h) return;
    loadRequestIntoForm(h);
    const { serverId, serverVersions, ...local } = h;
    showProject({ ...local, changed: [] }, false);
    closeAll();
  });
  $("#history-clear").onclick = () => { store.set("pm.history", []); renderHistory(); toast("This device's history was cleared"); };

  // ---------------- modals ----------------
  function open(id) {
    closeAll();
    $(id).classList.remove("hidden");
    $("#backdrop").classList.remove("hidden");
  }
  function closeAll() {
    $$(".modal, .drawer").forEach((m) => m.classList.add("hidden"));
    $("#backdrop").classList.add("hidden");
  }
  $("#backdrop").onclick = closeAll;
  $$("[data-close]").forEach((b) => (b.onclick = closeAll));
  $("#history-btn").onclick = () => { open("#history"); renderDrawer(); };
  $("#shortcuts-btn").onclick = () => open("#shortcuts-modal");

  let tplCat = "All";
  function renderTemplates() {
    const cats = ["All", ...new Set(TEMPLATES.map((t) => t.cat))];
    $("#tpl-cats").innerHTML = cats.map((c) => `<button class="chip ${c === tplCat ? "active" : ""}" data-cat="${c}">${c}</button>`).join("");
    const q = $("#tpl-search").value.trim().toLowerCase();
    const list = TEMPLATES.map((t, i) => ({ t, i }))
      .filter(({ t }) => (tplCat === "All" || t.cat === tplCat) && (!q || (t.title + t.text + t.cat).toLowerCase().includes(q)));
    $("#tpl-grid").innerHTML = list.map(({ t, i }) => {
      const p = PLATFORMS.find((x) => x.id === t.platform);
      return `<button class="tpl" data-tpl="${i}">
        <span class="tpl-top"><b>${esc(t.title)}</b><span class="tag" style="background:${p.color}22;color:${p.color}">${p.name}</span></span>
        <p>${esc(t.text)}</p>
      </button>`;
    }).join("") || `<div class="h-empty">No templates match.</div>`;
  }
  $("#templates-btn").onclick = () => { renderTemplates(); open("#templates-modal"); $("#tpl-search").focus(); };
  $("#tpl-search").addEventListener("input", renderTemplates);
  $("#tpl-cats").addEventListener("click", (e) => { const c = e.target.closest("[data-cat]"); if (c) { tplCat = c.dataset.cat; renderTemplates(); } });
  $("#tpl-grid").addEventListener("click", (e) => { const b = e.target.closest("[data-tpl]"); if (b) useTemplate(TEMPLATES[+b.dataset.tpl]); });

  // ---------------- keyboard ----------------
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (mod && e.key === "Enter") {
      e.preventDefault();
      if (document.activeElement === $("#refine-text")) refine();
      else generate();
    } else if (mod && e.key.toLowerCase() === "s" && state.project) {
      e.preventDefault();
      downloadZip();
    } else if (mod && e.key.toLowerCase() === "k" && state.project) {
      e.preventDefault();
      switchTab("files");
      $("#tree-search").focus();
    } else if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp") && state.project) {
      e.preventDefault();
      const paths = $$("#tree .file").map((b) => b.dataset.path);
      const i = paths.indexOf(state.selected);
      const next = paths[(i + (e.key === "ArrowDown" ? 1 : -1) + paths.length) % paths.length];
      if (next) { state.selected = next; renderTree(); renderFile(); }
    } else if (e.key === "Escape") {
      if ($(".viewer").classList.contains("fullscreen")) $(".viewer").classList.remove("fullscreen");
      else if (!$("#backdrop").classList.contains("hidden")) closeAll();
      else state.running?.abort();
    } else if (!typing && !mod && e.key.toLowerCase() === "f" && state.project) {
      $(".viewer").classList.toggle("fullscreen");
    }
  });

  window.addEventListener("beforeunload", (e) => {
    if (state.running) { e.preventDefault(); e.returnValue = ""; }
  });


  // ---------------- built-in engine mode ----------------
  const FEATURE_SNIPPETS = {
    heal: "A /heal and /feed command with a 60 second cooldown.",
    fly: "/fly toggles flight for admins.",
    homes: "Players can /sethome, /home and /delhome with up to 3 homes and a 3 second warmup.",
    spawn: "/spawn and /setspawn, new players start at spawn.",
    back: "/back returns you to where you died, 30 second cooldown.",
    tpa: "/tpa teleport requests that expire after 60 seconds.",
    warps: "Server warps with /warp, /warps and /setwarp.",
    kits: "Kits with /kit and a 1 day cooldown.",
    lifesteal: "Lifesteal: killing a player steals a heart. Max 20 hearts, start with 10 hearts, banned for 24 hours when eliminated.",
    economy: "An economy with coins: start with 100 coins, 2 coins per mob kill, /pay and /baltop.",
    combat: "Combat tag for 15 seconds that blocks /spawn and /home, and combat loggers die.",
    items: "Custom weapons: Frost Blade (right-click: freezes nearby enemies for 3s, 20s cooldown), Thunder Axe (lightning on the target every 5th hit).",
    doubledrops: "25% chance of double ore drops.",
    join: "Welcome message and title on join, plus a first-join broadcast.",
    announcer: "Announce \"&aJoin our Discord!\" every 10 minutes.",
    stats: "Track kills, deaths and kill streaks with a scoreboard.",
    bounties: "Bounties paid in diamonds with /bounty and /bounties.",
    graves: "Death chests that only the owner can open for 10 minutes.",
    staffchat: "Staff chat with /sc.",
    lobby: "/lobby and /hub send players to the server named lobby.",
  };

  const ENGINE_REFINE_CHIPS = [
    "Add homes with a 3 second warmup",
    "Add an economy with coins",
    "Add kill stats with a scoreboard",
    "Add death chests",
    "Add a 15 second combat tag",
    "Add bounties",
    "Make the cooldown 30 seconds",
  ];

  function engineBlocked(platform) {
    return !!state.serverConfig?.engine && platform === "fabric";
  }

  function applyEngineMode() {
    const cfg = state.serverConfig;
    const engine = !!cfg?.engine;
    $("#ai-settings").classList.toggle("hidden", engine);
    const note = $("#engine-note");
    if (!engine) { note.classList.add("hidden"); return; }
    $("#hero-sub").textContent = "Complete Paper, Spigot and Velocity plugins, assembled from tested modules that compile. Every number and message is configurable.";
    $("#refine-sub").textContent = "· e.g. “make the heal cooldown 10 seconds”, “add homes” or “remove fly”";
    $("#how").innerHTML = `<li><b>Read</b>: finds the features in your description and their numbers (cooldowns, limits, chances, item abilities).</li>
      <li><b>Assemble</b>: builds the plugin from tested, compile-checked Java modules in your package.</li>
      <li><b>Check</b>: automatic checks on plugin.yml, packages and commands.</li>
      <li><b>Report</b>: lists anything in your request that isn't in the library yet.</li>`;
    $("#refine-chips").innerHTML = ENGINE_REFINE_CHIPS.map((c) => `<button type="button" class="chip small" data-refine="${esc(c)}">${esc(c)}</button>`).join("");
    const feats = state.platform === "velocity" ? cfg.engineFeatures.velocity : cfg.engineFeatures.bukkit;
    note.innerHTML = `<b>Built-in engine:</b> builds from a library of tested, compile-checked features and tells you if part of your request isn't covered. Click a feature to add it:<br>` +
      feats.map((f) => `<span class="feat" data-feat="${esc(f.id)}">${esc(f.title)}</span>`).join("");
    note.classList.remove("hidden");
  }
  $("#engine-note").addEventListener("click", (e) => {
    const f = e.target.closest("[data-feat]");
    if (!f) return;
    const snippet = FEATURE_SNIPPETS[f.dataset.feat];
    if (!snippet) return;
    const d = $("#desc");
    d.value = (d.value.trim() ? d.value.trim() + "\n" : "") + snippet;
    updateDescMeta();
    d.focus();
  });

  // ---------------- accounts ----------------
  async function api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  let cloudCount = 0;

  async function initAccount() {
    try {
      const { user } = await api("GET", "/api/auth/me");
      setUser(user);
    } catch {
      setUser(null);
    }
  }

  async function setUser(user) {
    state.user = user;
    const accounts = !!state.serverConfig?.accounts;
    $("#signin-btn").classList.toggle("hidden", !accounts || !!user);
    $("#account-wrap").classList.toggle("hidden", !user);
    if (user) {
      $("#avatar").textContent = (user.name || user.email || "?")[0].toUpperCase();
      $("#account-name").textContent = user.name;
      $("#account-email").textContent = user.email;
      if (user.settings?.options) {
        state.options = { ...DEFAULT_OPTIONS, ...user.settings.options };
        syncOptionsUI();
      }
      if (!$("#author").value.trim()) {
        $("#author").value = user.settings?.author || user.name || "";
        updateIdentity();
      }
      try { cloudCount = (await api("GET", "/api/projects")).projects.length; } catch { cloudCount = 0; }
    }
    refreshCount();
    renderSaveState();
  }

  function refreshCount() {
    $("#history-count").textContent = state.user ? cloudCount : store.get("pm.history", []).length;
  }

  let authMode = "login";
  function openAuth(mode = "login", lead) {
    authMode = mode;
    $$(".auth-tab").forEach((t) => t.classList.toggle("active", t.dataset.mode === mode));
    $$(".signup-only").forEach((el) => el.classList.toggle("hidden", mode !== "signup"));
    $("#auth-submit").textContent = mode === "signup" ? "Create account" : "Sign in";
    $("#auth-password").autocomplete = mode === "signup" ? "new-password" : "current-password";
    $("#auth-lead").textContent = lead || (mode === "signup" ? "Create a free account to keep your projects on every device." : "Sign in to keep your projects on every device.");
    $("#auth-error").classList.add("hidden");
    open("#auth-modal");
    setTimeout(() => (mode === "signup" ? $("#auth-name") : $("#auth-email")).focus(), 30);
  }
  $("#signin-btn").onclick = () => openAuth("login");
  $$(".auth-tab").forEach((b) => (b.onclick = () => openAuth(b.dataset.mode)));

  $("#auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#auth-submit");
    btn.disabled = true;
    $("#auth-error").classList.add("hidden");
    try {
      const body = { email: $("#auth-email").value.trim(), password: $("#auth-password").value, name: $("#auth-name").value.trim() };
      const { user } = await api("POST", authMode === "signup" ? "/api/auth/signup" : "/api/auth/login", body);
      $("#auth-password").value = "";
      closeAll();
      await setUser(user);
      toast(authMode === "signup" ? `Welcome, ${user.name}! Your projects will now be saved.` : `Signed in as ${user.name}`);
      if (state.project && !state.project.serverId) cloudSave(state.project, "Saved after signing in");
    } catch (err) {
      $("#auth-error").textContent = err.message;
      $("#auth-error").classList.remove("hidden");
    } finally {
      btn.disabled = false;
    }
  });

  $("#account-btn").onclick = (e) => { e.stopPropagation(); $("#account-menu").classList.toggle("hidden"); };
  document.addEventListener("click", () => {
    $("#account-menu").classList.add("hidden");
    $("#versions-menu").classList.add("hidden");
  });
  $("#account-menu").addEventListener("click", async (e) => {
    const act = e.target.closest("[data-acc]")?.dataset.acc;
    if (!act) return;
    if (act === "projects") { open("#history"); renderDrawer(); }
    else if (act === "settings") { $("#profile-name").value = state.user?.name || ""; open("#settings-modal"); }
    else if (act === "signout") {
      try { await api("POST", "/api/auth/logout"); } catch { /* signed out locally anyway */ }
      if (state.project) { delete state.project.serverId; delete state.project.serverVersions; }
      await setUser(null);
      toast("Signed out");
    }
  });

  $("#profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const { name } = await api("PUT", "/api/auth/profile", { name: $("#profile-name").value.trim() });
      state.user.name = name;
      $("#account-name").textContent = name;
      $("#avatar").textContent = name[0].toUpperCase();
      toast("Name saved");
    } catch (err) { toast(err.message, "error"); }
  });
  $("#password-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("POST", "/api/auth/password", { current: $("#pw-current").value, next: $("#pw-next").value });
      $("#pw-current").value = "";
      $("#pw-next").value = "";
      toast("Password changed. Other devices were signed out.");
    } catch (err) { toast(err.message, "error"); }
  });
  $("#delete-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!confirm("Delete your account and every saved project permanently? This can't be undone.")) return;
    try {
      await api("POST", "/api/auth/delete", { password: $("#delete-password").value });
      $("#delete-password").value = "";
      closeAll();
      if (state.project) { delete state.project.serverId; delete state.project.serverVersions; }
      await setUser(null);
      toast("Your account was deleted");
    } catch (err) { toast(err.message, "error"); }
  });

  // ---------------- cloud projects ----------------
  function stripForSave(p) {
    const { build, serverId, serverVersions, _saveState, _saveError, ...rest } = p;
    return { ...rest, build: build ? { ...build, jar: undefined } : null };
  }

  async function cloudSave(project, label) {
    if (!state.user || !project) { renderSaveState(); return; }
    project._saveState = "saving";
    if (state.project === project) renderSaveState();
    try {
      const payload = { project: stripForSave(project), label };
      const res = project.serverId
        ? await api("PUT", `/api/projects/${project.serverId}`, payload)
        : await api("POST", "/api/projects", payload);
      if (!project.serverId) cloudCount++;
      project.serverId = res.id;
      project.serverVersions = res.versions;
      project._saveState = "saved";
    } catch (err) {
      project._saveState = "error";
      project._saveError = err.message;
      if (err.status === 401) await setUser(null);
    }
    if (state.project === project) renderSaveState();
    refreshCount();
  }

  function renderSaveState() {
    const el = $("#save-state");
    const p = state.project;
    const versions = $("#versions-wrap");
    versions.classList.add("hidden");
    if (!p || !state.serverConfig?.accounts) { el.textContent = ""; return; }
    if (!state.user) {
      el.className = "save-state bad";
      el.innerHTML = `Not saved · <button type="button" id="save-signin">Sign in to save</button>`;
      $("#save-signin").onclick = () => openAuth("signup", "Create a free account to keep this project and see every version of it.");
      return;
    }
    const s = p._saveState;
    el.className = `save-state ${s === "saved" ? "ok" : s === "error" ? "bad" : ""}`;
    el.textContent = s === "saving" ? "Saving…" : s === "error" ? `Not saved: ${p._saveError}` : p.serverId ? "✓ Saved to your account" : "";
    if (p.serverVersions?.length) {
      versions.classList.remove("hidden");
      $("#versions-count").textContent = p.serverVersions.length;
    }
  }

  $("#versions-btn").onclick = (e) => {
    e.stopPropagation();
    const p = state.project;
    const menu = $("#versions-menu");
    menu.innerHTML = (p?.serverVersions || []).map((v, i) => `
      <button class="v-item ${i === 0 ? "current" : ""}" data-ver="${esc(v.id)}">
        <span>${esc(v.label)}</span>
        <small>${new Date(v.createdAt).toLocaleString()}${i === 0 ? " · current" : " · click to restore"}</small>
      </button>`).join("") || `<div class="menu-info">No versions yet</div>`;
    menu.classList.toggle("hidden");
  };
  $("#versions-menu").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-ver]");
    const p = state.project;
    if (!b || !p?.serverId || b.classList.contains("current")) return;
    try {
      const v = await api("GET", `/api/projects/${p.serverId}/versions/${b.dataset.ver}`);
      const restored = { ...v.project, serverId: p.serverId, serverVersions: p.serverVersions, changed: [] };
      restored.lastEdit = makeEdit(p.files, restored.files, `Restored "${v.label}"`);
      restored.changed = restored.lastEdit.files.map((f) => f.path);
      loadRequestIntoForm(restored);
      showProject(restored, true, `Restored "${v.label}"`.slice(0, 190));
      toast(`Restored "${v.label}"`);
    } catch (err) { toast(err.message, "error"); }
  });

  async function renderDrawer() {
    const list = $("#history-list");
    const cta = $("#drawer-cta");
    cta.classList.add("hidden");
    if (!state.user) {
      $("#drawer-title").textContent = "Recent projects (this device)";
      $("#history-clear").classList.remove("hidden");
      if (state.serverConfig?.accounts) {
        cta.innerHTML = `<span>Sign in to keep projects on every device, with full version history.</span><button class="primary small" type="button" id="cta-signin">Sign in or create account</button>`;
        cta.classList.remove("hidden");
        $("#cta-signin").onclick = () => openAuth("signup");
      }
      renderLocalList();
      return;
    }
    $("#drawer-title").textContent = "My projects";
    $("#history-clear").classList.add("hidden");
    list.innerHTML = `<div class="h-empty">Loading…</div>`;
    let projects = [];
    try {
      projects = (await api("GET", "/api/projects")).projects;
      cloudCount = projects.length;
      refreshCount();
    } catch (err) {
      list.innerHTML = `<div class="h-empty">${esc(err.message)}</div>`;
      return;
    }
    const imported = new Set(store.get("pm.imported", []));
    const local = store.get("pm.history", []).filter((h) => !imported.has(h.createdAt));
    if (local.length) {
      cta.innerHTML = `<span>${local.length} project(s) on this device aren't in your account yet.</span><button class="secondary" type="button" id="cta-import">Add them to my account</button>`;
      cta.classList.remove("hidden");
      $("#cta-import").onclick = () => importLocal(local);
    }
    const q = $("#drawer-search").value.trim().toLowerCase();
    const shown = projects.filter((p) => !q || `${p.title} ${p.summary}`.toLowerCase().includes(q));
    const plat = (id) => PLATFORMS.find((x) => x.id === id)?.name || id;
    list.innerHTML = shown.length ? shown.map((p) => `
      <div class="h-row">
        <button class="h-item" data-cloud="${esc(p.id)}">
          <b>${esc(p.title)}${state.project?.serverId === p.id ? `<span class="h-badge">open</span>` : ""}</b>
          <small>${esc(plat(p.platform))} · MC ${esc(p.mcVersion)} · ${p.fileCount} files · updated ${new Date(p.updatedAt).toLocaleString()}</small>
          <small>${esc((p.summary || "").slice(0, 110))}${(p.summary || "").length > 110 ? "…" : ""}</small>
        </button>
        <span class="h-actions">
          <button type="button" data-rename="${esc(p.id)}">Rename</button>
          <button type="button" class="danger" data-delete="${esc(p.id)}">Delete</button>
        </span>
      </div>`).join("") : `<div class="h-empty">${projects.length ? "No projects match." : "No saved projects yet. Generate one and it's saved here automatically."}</div>`;
  }
  $("#drawer-search").addEventListener("input", () => (state.user ? renderDrawer() : renderLocalList()));

  async function importLocal(local) {
    const imported = store.get("pm.imported", []);
    let ok = 0;
    for (const h of local) {
      try {
        await api("POST", "/api/projects", { project: stripForSave(h), label: "Added from this device" });
        imported.push(h.createdAt);
        ok++;
      } catch { /* skip projects that fail validation */ }
    }
    store.set("pm.imported", imported);
    toast(`Added ${ok} project(s) to your account`);
    renderDrawer();
  }

  $("#history-list").addEventListener("click", async (e) => {
    const open_ = e.target.closest("[data-cloud]");
    const rename = e.target.closest("[data-rename]");
    const del = e.target.closest("[data-delete]");
    try {
      if (open_) {
        const res = await api("GET", `/api/projects/${open_.dataset.cloud}`);
        const project = { ...res.project, serverId: res.id, serverVersions: res.versions, _saveState: "saved", changed: [] };
        loadRequestIntoForm(project);
        showProject(project, false);
        closeAll();
      } else if (rename) {
        const title = prompt("New name for this project:");
        if (!title?.trim()) return;
        await api("PATCH", `/api/projects/${rename.dataset.rename}`, { title: title.trim() });
        renderDrawer();
      } else if (del) {
        if (!confirm("Delete this project and all of its versions permanently?")) return;
        await api("DELETE", `/api/projects/${del.dataset.delete}`);
        if (state.project?.serverId === del.dataset.delete) { delete state.project.serverId; delete state.project.serverVersions; renderSaveState(); }
        toast("Project deleted");
        renderDrawer();
      }
    } catch (err) { toast(err.message, "error"); }
  });

  // ---------------- changes (diff) ----------------
  function makeEdit(beforeFiles, afterFiles, instruction) {
    const before = new Map(beforeFiles.map((f) => [f.path, f.content]));
    const after = new Map(afterFiles.map((f) => [f.path, f.content]));
    const paths = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p) !== after.get(p)).sort();
    let budget = 600000;
    const files = paths.map((path) => {
      const b = before.get(path) ?? null;
      const a = after.get(path) ?? null;
      const size = (b?.length || 0) + (a?.length || 0);
      budget -= size;
      return budget > 0 ? { path, before: b, after: a } : { path, before: null, after: null, skipped: true, status: b == null ? "added" : a == null ? "deleted" : "changed" };
    });
    return { instruction, at: Date.now(), files };
  }

  function diffLines(oldText, newText) {
    const A = oldText.split("\n");
    const B = newText.split("\n");
    let start = 0;
    while (start < A.length && start < B.length && A[start] === B[start]) start++;
    let endA = A.length - 1;
    let endB = B.length - 1;
    while (endA >= start && endB >= start && A[endA] === B[endB]) { endA--; endB--; }
    const a = A.slice(start, endA + 1);
    const b = B.slice(start, endB + 1);
    const ops = [];
    for (let i = 0; i < start; i++) ops.push({ t: " ", s: A[i], a: i + 1, b: i + 1 });
    const n = a.length;
    const m = b.length;
    if (n * m > 4_000_000) {
      a.forEach((s, i) => ops.push({ t: "-", s, a: start + i + 1, b: "" }));
      b.forEach((s, j) => ops.push({ t: "+", s, a: "", b: start + j + 1 }));
    } else {
      const w = m + 1;
      const dp = new Uint32Array((n + 1) * w);
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          dp[i * w + j] = a[i] === b[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < n || j < m) {
        if (i < n && j < m && a[i] === b[j]) { ops.push({ t: " ", s: a[i], a: start + i + 1, b: start + j + 1 }); i++; j++; }
        else if (j < m && (i >= n || dp[i * w + j + 1] >= dp[(i + 1) * w + j])) { ops.push({ t: "+", s: b[j], a: "", b: start + j + 1 }); j++; }
        else { ops.push({ t: "-", s: a[i], a: start + i + 1, b: "" }); i++; }
      }
    }
    for (let k = endA + 1, l = endB + 1; k < A.length; k++, l++) ops.push({ t: " ", s: A[k], a: k + 1, b: l + 1 });
    return ops;
  }

  function renderDiffs(project) {
    const edit = project.lastEdit;
    const tab = $('.tab[data-tab="changes"]');
    if (!edit?.files?.length) {
      tab.classList.add("hidden");
      if (tab.classList.contains("active")) switchTab("files");
      return;
    }
    tab.classList.remove("hidden");
    $("#changes-count").textContent = edit.files.length;
    const CONTEXT = 3;
    const parts = [`<div class="diff-summary">“${esc(edit.instruction)}” · ${new Date(edit.at).toLocaleString()} · ${edit.files.length} file(s)</div>`];
    for (const f of edit.files) {
      if (f.skipped) {
        parts.push(`<div class="diff"><div class="diff-head"><span>${esc(f.path)}</span><span>${f.status}</span></div><div class="diff-note">Too large to show here.</div></div>`);
        continue;
      }
      const ops = diffLines(f.before ?? "", f.after ?? "").filter((o, i, all) => !(f.before == null && o.t === "-" && o.s === "") && !(f.after == null && o.t === "+" && o.s === ""));
      const adds = ops.filter((o) => o.t === "+").length;
      const dels = ops.filter((o) => o.t === "-").length;
      const show = new Array(ops.length).fill(false);
      ops.forEach((o, i) => {
        if (o.t !== " ") for (let k = Math.max(0, i - CONTEXT); k <= Math.min(ops.length - 1, i + CONTEXT); k++) show[k] = true;
      });
      let html = "";
      let hidden = 0;
      let rendered = 0;
      ops.forEach((o, i) => {
        if (!show[i]) { hidden++; return; }
        if (hidden) { html += `<div class="diff-gap">⋯ ${hidden} unchanged line(s)</div>`; hidden = 0; }
        if (rendered++ > 1500) return;
        html += `<div class="diff-line ${o.t === "+" ? "add" : o.t === "-" ? "del" : ""}"><span>${o.a}</span><span>${o.b}</span><span>${o.t === " " ? "" : o.t}</span><span>${esc(o.s)}</span></div>`;
      });
      if (hidden) html += `<div class="diff-gap">⋯ ${hidden} unchanged line(s)</div>`;
      const status = f.before == null ? "new file" : f.after == null ? "deleted" : "";
      parts.push(`<div class="diff"><div class="diff-head"><span>${esc(f.path)}${status ? ` · ${status}` : ""}</span><span><span class="stat-add">+${adds}</span> <span class="stat-del">−${dels}</span></span></div><div class="diff-body">${html}</div></div>`);
    }
    $("#diffs").innerHTML = parts.join("");
  }

  // ---------------- init ----------------
  $("#author").value = store.get("pm.author", "");
  $("#author").addEventListener("change", () => store.set("pm.author", $("#author").value.trim()));
  renderPlatforms();
  syncOptionsUI();
  updateDescMeta();
  applyCodePrefs();
  renderHistory();
  loadConfig().then(updateSummary);
})();
