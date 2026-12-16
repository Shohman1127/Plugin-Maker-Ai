// Feature catalog for the built-in engine (Paper / Spigot).
// Each feature: how it's recognised, what numbers it reads from the description,
// and its commands, permissions, config and messages (English + Japanese).

// ---------- text helpers ----------

const UNIT = { s: 1, sec: 1, secs: 1, second: 1, seconds: 1, m: 60, min: 60, mins: 60, minute: 60, minutes: 60, h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, d: 86400, day: 86400, days: 86400 };
const DUR_RE = /(\d+(?:\.\d+)?)\s*-?\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d)\b/i;
const DUR_RE_G = new RegExp(DUR_RE.source, "gi");
const JA_DUR_RE = /(\d+)\s*(秒|分|時間|日)/;

export function duration(text, near) {
  if (!text) return null;
  if (near) {
    const idx = text.search(near);
    if (idx >= 0) {
      const window = text.slice(Math.max(0, idx - 40), idx + 60);
      const d = duration(window);
      if (d != null) return d;
    }
  }
  const m = text.match(DUR_RE);
  if (m) return Math.round(parseFloat(m[1]) * UNIT[m[2].toLowerCase()]);
  const j = text.match(JA_DUR_RE);
  if (j) return parseInt(j[1], 10) * { 秒: 1, 分: 60, 時間: 3600, 日: 86400 }[j[2]];
  return null;
}

const UNIT_SRC = "(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d)\\b";

/** A duration attached to a word: "20s cooldown", "cooldown of 20 seconds", "expire after 1 minute". */
export function near(text, word) {
  if (!text) return null;
  const w = word.source;
  const before = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*-?\\s*${UNIT_SRC}\\s*(?:-\\s*)?(?:long\\s+)?(?:${w})`, "i");
  const after = new RegExp(`(?:${w})\\w*\\s*(?:of|is|time|:|=|lasts?|for|after|in|within|every)?\\s*(\\d+(?:\\.\\d+)?)\\s*-?\\s*${UNIT_SRC}`, "i");
  const found = [before, after].map((re) => text.match(re)).filter(Boolean).sort((a, b) => a.index - b.index);
  return found.length ? Math.round(parseFloat(found[0][1]) * UNIT[found[0][2].toLowerCase()]) : null;
}

export function allDurations(text) {
  return [...String(text).matchAll(DUR_RE_G)].map((m) => Math.round(parseFloat(m[1]) * UNIT[m[2].toLowerCase()]));
}

export function num(text, re) {
  const m = text && text.match(re);
  return m ? parseFloat(m[1]) : null;
}

export function percent(text) {
  return num(text, /(\d+(?:\.\d+)?)\s*%/) ?? num(text, /(\d+(?:\.\d+)?)\s*percent/i);
}

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const clamp = (v, lo, hi, d) => (v == null || Number.isNaN(v) ? d : Math.min(hi, Math.max(lo, v)));

// ---------- messages shared by every plugin ----------

export const CORE_MESSAGES = {
  "no-permission": ["&cYou don't have permission to do that.", "&cその操作を行う権限がありません。"],
  "player-not-found": ["&cPlayer {a}{player}&c wasn't found.", "&cプレイヤー {a}{player}&c が見つかりません。"],
  "players-only": ["&cOnly players can use this command.", "&cこのコマンドはプレイヤーのみ使用できます。"],
  cooldown: ["&cPlease wait {a}{time}&c before doing that again.", "&cあと {a}{time}&c 待ってください。"],
  usage: ["&7Usage: {a}{usage}", "&7使い方: {a}{usage}"],
  "invalid-number": ["&cThat isn't a valid number.", "&c有効な数値ではありません。"],
  reloaded: ["{p}Config reloaded.", "{p}設定を再読み込みしました。"],
  "unknown-subcommand": ["&cUnknown subcommand. Try {a}/{label} help", "&c不明なサブコマンドです。{a}/{label} help&c を試してください。"],
  "rule-done": ["{p}Done.", "{p}完了しました。"],
  "admin-help-header": ["{p}&lCommands &7(v{version})", "{p}&lコマンド一覧 &7(v{version})"],
  "teleport-warmup": ["{p}Teleporting in {a}{time}s{p}... don't move.", "{p}{a}{time}秒{p}後にテレポートします。動かないでください。"],
  "teleport-cancelled": ["&cTeleport cancelled because you moved or took damage.", "&c移動またはダメージによりテレポートがキャンセルされました。"],
};

// ---------- features ----------

export const FEATURES = [
  {
    id: "heal",
    title: "Heal & feed",
    className: "HealModule",
    match: /\/heal\b|\/feed\b|\bheal(s|ing)?\b(?![- ]?(per|on) hit)|\bfeed\b|回復|ヒール/i,
    params(t) {
      return {
        healCooldown: near(t, /cooldown|クールダウン/) ?? 60,
        feedCooldown: near(t.match(/feed[^.]*/i)?.[0] || "", /cooldown/) ?? near(t, /cooldown|クールダウン/) ?? 60,
        clearEffects: !/don'?t clear|keep (the )?effects/i.test(t),
      };
    },
    describe: (p) => `/heal and /feed with ${p.healCooldown}s / ${p.feedCooldown}s cooldowns${p.clearEffects ? ", clears bad effects" : ""}`,
    commands: [
      { name: "heal", desc: "Heal yourself or another player", usage: "/heal [player]", perm: "heal" },
      { name: "feed", desc: "Fill your hunger", usage: "/feed [player]", perm: "feed" },
    ],
    permissions: [
      { node: "heal", desc: "Use /heal", level: "player" },
      { node: "heal.others", desc: "Heal other players", level: "op" },
      { node: "heal.bypass", desc: "Skip the /heal cooldown", level: "op" },
      { node: "feed", desc: "Use /feed", level: "player" },
      { node: "feed.others", desc: "Feed other players", level: "op" },
      { node: "feed.bypass", desc: "Skip the /feed cooldown", level: "op" },
    ],
    config: (p) => `heal:\n  heal-cooldown-seconds: ${p.healCooldown}\n  feed-cooldown-seconds: ${p.feedCooldown}\n  clear-negative-effects: ${p.clearEffects}`,
    messages: {
      healed: ["{p}You have been healed!", "{p}回復しました！"],
      fed: ["{p}Your hunger has been filled.", "{p}満腹になりました。"],
      "healed-other": ["{p}You healed {a}{player}{p}.", "{a}{player}{p} を回復しました。"],
      "fed-other": ["{p}You fed {a}{player}{p}.", "{a}{player}{p} を満腹にしました。"],
    },
  },
  {
    id: "fly",
    title: "Fly",
    className: "FlyModule",
    match: /\/fly\b|\bfly (command|mode|toggle)|toggle (flight|fly)|\bflight\b|飛行/i,
    params: () => ({}),
    describe: () => "/fly toggles flight for yourself or others",
    commands: [{ name: "fly", desc: "Toggle flight", usage: "/fly [player]", perm: "fly" }],
    permissions: [
      { node: "fly", desc: "Use /fly", level: "op" },
      { node: "fly.others", desc: "Toggle flight for others", level: "op" },
    ],
    config: () => "",
    messages: {
      "fly-on": ["{p}Flight {a}enabled{p}.", "{p}飛行を{a}有効{p}にしました。"],
      "fly-off": ["{p}Flight {a}disabled{p}.", "{p}飛行を{a}無効{p}にしました。"],
      "fly-on-other": ["{p}Enabled flight for {a}{player}{p}.", "{a}{player}{p} の飛行を有効にしました。"],
      "fly-off-other": ["{p}Disabled flight for {a}{player}{p}.", "{a}{player}{p} の飛行を無効にしました。"],
    },
  },
  {
    id: "homes",
    title: "Homes",
    className: "HomesModule",
    needsTeleport: true,
    match: /\/?sethome|\/home\b|\bhomes?\b|ホーム/i,
    params(t) {
      return {
        limit: clamp(num(t, /(\d+)\s*homes?/i) ?? num(t, /(?:max|limit|up to)\D{0,12}(\d+)/i), 1, 200, 3),
        cooldown: near(t, /cooldown/) ?? 0,
      };
    },
    describe: (p) => `/sethome, /home, /delhome, /homes, ${p.limit} homes by default (more via permissions)`,
    commands: [
      { name: "sethome", desc: "Save a home", usage: "/sethome [name]", perm: "homes" },
      { name: "home", desc: "Teleport to a home", usage: "/home [name]", perm: "homes" },
      { name: "delhome", desc: "Delete a home", usage: "/delhome <name>", perm: "homes" },
      { name: "homes", desc: "List your homes", usage: "/homes", perm: "homes" },
    ],
    permissions: [
      { node: "homes", desc: "Use homes", level: "player" },
      { node: "homes.limit.10", desc: "Example: allow 10 homes (any number works)", level: "none" },
    ],
    config: (p) => `homes:\n  default-limit: ${p.limit}\n  cooldown-seconds: ${p.cooldown}`,
    messages: {
      "home-set": ["{p}Home {a}{home}{p} saved.", "{p}ホーム {a}{home}{p} を保存しました。"],
      "home-teleported": ["{p}Welcome home ({a}{home}{p}).", "{p}ホーム {a}{home}{p} にテレポートしました。"],
      "home-deleted": ["{p}Home {a}{home}{p} deleted.", "{p}ホーム {a}{home}{p} を削除しました。"],
      "home-not-found": ["&cYou don't have a home called {a}{home}&c.", "&c{a}{home}&c というホームはありません。"],
      "home-limit": ["&cYou can only have {a}{limit}&c homes.", "&cホームは {a}{limit}&c 個までです。"],
      "home-invalid-name": ["&cHome names can use letters, numbers, - and _ (max 16).", "&cホーム名は英数字・-・_（16文字まで）で指定してください。"],
      "home-none": ["&7You have no homes yet. Use {a}/sethome&7.", "&7ホームがありません。{a}/sethome&7 で作成できます。"],
      "home-list": ["{p}Homes ({a}{count}/{limit}{p}): &f{homes}", "{p}ホーム（{a}{count}/{limit}{p}）: &f{homes}"],
      "homes-title": ["&8Your homes", "&8ホーム一覧"],
    },
  },
  {
    id: "spawn",
    title: "Spawn",
    className: "SpawnModule",
    needsTeleport: true,
    match: /\/spawn\b|\/?setspawn|teleport(s|ed)? (you |players? )?(to|back to) (the )?spawn|spawn (command|point)|スポーン/i,
    params: (t) => ({
      cooldown: near(t, /cooldown/) ?? 0,
      everyJoin: /every (time|join)|always.*join/i.test(t),
    }),
    describe: (p) => `/spawn and /setspawn${p.everyJoin ? ", teleports to spawn on every join" : ", new players start at spawn"}`,
    commands: [
      { name: "spawn", desc: "Teleport to spawn", usage: "/spawn", perm: "spawn" },
      { name: "setspawn", desc: "Set the server spawn", usage: "/setspawn", perm: "admin" },
    ],
    permissions: [{ node: "spawn", desc: "Use /spawn", level: "player" }],
    config: (p) => `spawn:\n  cooldown-seconds: ${p.cooldown}\n  teleport-on-first-join: true\n  teleport-on-every-join: ${p.everyJoin}\n  respawn-at-spawn: true`,
    messages: {
      "spawn-set": ["{p}Spawn set to your location.", "{p}現在地をスポーンに設定しました。"],
      "spawn-teleported": ["{p}Teleported to spawn.", "{p}スポーンにテレポートしました。"],
    },
  },
  {
    id: "back",
    title: "Back",
    className: "BackModule",
    needsTeleport: true,
    match: /\/back\b|\bback command|last (death|location)|where (they|you) (last )?died/i,
    params: (t) => ({ cooldown: near(t, /cooldown/) ?? 30 }),
    describe: (p) => `/back to your last death or teleport location (${p.cooldown}s cooldown)`,
    commands: [{ name: "back", desc: "Return to your last location", usage: "/back", perm: "back" }],
    permissions: [{ node: "back", desc: "Use /back", level: "player" }],
    config: (p) => `back:\n  cooldown-seconds: ${p.cooldown}\n  death-hint: true`,
    messages: {
      "back-none": ["&cThere's nowhere to go back to.", "&c戻る場所がありません。"],
      "back-teleported": ["{p}Returned to your last location.", "{p}前の場所に戻りました。"],
      "back-death-hint": ["&7You died at {a}{coords}&7. Use {a}/back&7 to return.", "&7{a}{coords}&7 で死亡しました。{a}/back&7 で戻れます。"],
    },
  },
  {
    id: "tpa",
    title: "Teleport requests",
    className: "TpaModule",
    needsTeleport: true,
    match: /\/tpa\b|\btpa\b|teleport requests?|tpaccept/i,
    params: (t) => ({
      timeout: near(t, /expire|timeout|time out|last/) ?? 60,
      cooldown: near(t, /cooldown/) ?? 10,
    }),
    describe: (p) => `/tpa, /tpahere, /tpaccept, /tpdeny (requests expire after ${p.timeout}s)`,
    commands: [
      { name: "tpa", desc: "Ask to teleport to a player", usage: "/tpa <player>", perm: "tpa" },
      { name: "tpahere", desc: "Ask a player to teleport to you", usage: "/tpahere <player>", perm: "tpa" },
      { name: "tpaccept", desc: "Accept a teleport request", usage: "/tpaccept", perm: "tpa" },
      { name: "tpdeny", desc: "Deny a teleport request", usage: "/tpdeny", perm: "tpa" },
    ],
    permissions: [{ node: "tpa", desc: "Use teleport requests", level: "player" }],
    config: (p) => `tpa:\n  timeout-seconds: ${p.timeout}\n  cooldown-seconds: ${p.cooldown}`,
    messages: {
      "tpa-sent": ["{p}Request sent to {a}{player}{p}.", "{a}{player}{p} にリクエストを送りました。"],
      "tpa-received": ["{a}{player}{p} wants to teleport to you. {a}/tpaccept{p} or {a}/tpdeny{p} ({time}s).", "{a}{player}{p} がテレポートを希望しています。{a}/tpaccept{p} または {a}/tpdeny{p}（{time}秒）"],
      "tpahere-received": ["{a}{player}{p} wants you to teleport to them. {a}/tpaccept{p} or {a}/tpdeny{p} ({time}s).", "{a}{player}{p} があなたを呼んでいます。{a}/tpaccept{p} または {a}/tpdeny{p}（{time}秒）"],
      "tpa-none": ["&cYou have no pending teleport requests.", "&c保留中のリクエストはありません。"],
      "tpa-denied": ["{p}Request denied.", "{p}リクエストを拒否しました。"],
      "tpa-denied-other": ["&c{player} denied your request.", "&c{player} がリクエストを拒否しました。"],
      "tpa-accepted": ["{a}{player}{p} accepted your request.", "{a}{player}{p} がリクエストを承認しました。"],
      "tpa-teleported": ["{p}Teleported to {a}{player}{p}.", "{a}{player}{p} にテレポートしました。"],
    },
  },
  {
    id: "warps",
    title: "Warps",
    className: "WarpsModule",
    needsTeleport: true,
    match: /\/warps?\b|\bwarps?\b|ワープ/i,
    params: (t) => ({ perWarp: /per[- ]warp permission|each warp (has|needs) (a )?permission/i.test(t) }),
    describe: (p) => `/warp, /warps, /setwarp, /delwarp${p.perWarp ? " with per-warp permissions" : ""}`,
    commands: [
      { name: "warp", desc: "Teleport to a warp", usage: "/warp <name>", perm: "warp" },
      { name: "warps", desc: "List warps", usage: "/warps", perm: "warp" },
      { name: "setwarp", desc: "Create a warp", usage: "/setwarp <name>", perm: "admin" },
      { name: "delwarp", desc: "Delete a warp", usage: "/delwarp <name>", perm: "admin" },
    ],
    permissions: [{ node: "warp", desc: "Use warps", level: "player" }],
    config: (p) => `warps:\n  per-warp-permission: ${p.perWarp}`,
    messages: {
      "warp-set": ["{p}Warp {a}{warp}{p} created.", "{p}ワープ {a}{warp}{p} を作成しました。"],
      "warp-deleted": ["{p}Warp {a}{warp}{p} deleted.", "{p}ワープ {a}{warp}{p} を削除しました。"],
      "warp-teleported": ["{p}Warped to {a}{warp}{p}.", "{a}{warp}{p} にワープしました。"],
      "warp-not-found": ["&cThere's no warp called {a}{warp}&c.", "&c{a}{warp}&c というワープはありません。"],
      "warp-invalid-name": ["&cWarp names can use letters, numbers, - and _.", "&cワープ名は英数字・-・_ で指定してください。"],
      "warp-none": ["&7There are no warps yet.", "&7ワープはまだありません。"],
      "warp-list": ["{p}Warps: &f{warps}", "{p}ワープ: &f{warps}"],
      "warps-title": ["&8Warps", "&8ワープ一覧"],
    },
  },
  {
    id: "kits",
    title: "Kits",
    className: "KitsModule",
    match: /\/kits?\b|\bkits?\b|キット/i,
    params: (t) => ({ cooldown: near(t, /cooldown|every/) ?? (/hourly|once an hour/i.test(t) ? 3600 : /weekly|once a week/i.test(t) ? 604800 : 86400) }),
    describe: (p) => `/kit and /kits with starter and pvp kits (${p.cooldown}s cooldown, editable in config)`,
    commands: [
      { name: "kit", desc: "Claim a kit", usage: "/kit <name>", perm: "kits" },
      { name: "kits", desc: "List kits", usage: "/kits", perm: "kits" },
    ],
    permissions: [{ node: "kits", desc: "Use kits", level: "player" }],
    config: (p) => `kits:
  starter:
    cooldown-seconds: ${p.cooldown}
    permission: false
    items:
      - 'STONE_SWORD:1'
      - 'STONE_PICKAXE:1'
      - 'STONE_AXE:1'
      - 'BREAD:16'
      - 'TORCH:16'
  pvp:
    cooldown-seconds: ${Math.max(p.cooldown, 3600)}
    permission: true
    items:
      - 'IRON_SWORD:1'
      - 'IRON_HELMET:1'
      - 'IRON_CHESTPLATE:1'
      - 'IRON_LEGGINGS:1'
      - 'IRON_BOOTS:1'
      - 'GOLDEN_APPLE:3'`,
    messages: {
      "kit-received": ["{p}You received the {a}{kit}{p} kit!", "{a}{kit}{p} キットを受け取りました！"],
      "kit-not-found": ["&cThere's no kit called {a}{kit}&c.", "&c{a}{kit}&c というキットはありません。"],
      "kit-none": ["&7No kits are available to you.", "&7利用できるキットはありません。"],
      "kit-list": ["{p}Kits: &f{kits}", "{p}キット: &f{kits}"],
      "kits-title": ["&8Kits", "&8キット一覧"],
    },
  },
  {
    id: "lifesteal",
    title: "Lifesteal",
    className: "LifestealModule",
    match: /life ?steal|steal(s|ing)? (a |one )?hearts?|hearts? (from|on) (kill|death)|\/withdraw|heart items?|withdraw(s|n)? hearts?|turns? hearts? into|max(imum)? \d+ hearts|takes? (one|a) heart|ライフスティール/i,
    params(t) {
      const max = clamp(num(t, /max(?:imum)?\s*(?:of\s*)?(\d+)\s*hearts?/i) ?? num(t, /(\d+)\s*hearts?\s*max/i) ?? num(t, /up to\s*(\d+)\s*hearts?/i), 2, 100, 20);
      const min = clamp(num(t, /min(?:imum)?\s*(?:of\s*)?(\d+)\s*hearts?/i) ?? num(t, /(?:\bat|below|reach(?:es)?|drops? to)\s*(\d+)\s*hearts?/i), 0, max - 1, 1);
      const start = clamp(num(t, /start(?:s|ing)?\s*(?:with|at)?\s*(\d+)\s*hearts?/i), min + 1, max, Math.min(10, max));
      const banSec = near(t, /ban|eliminat/);
      return {
        max, min, start,
        banMinutes: /never ban|no ban|don'?t ban/i.test(t) ? 0 : banSec != null ? Math.max(1, Math.round(banSec / 60)) : 1440,
        natural: /natural|any death|all deaths|mob/i.test(t),
      };
    },
    describe: (p) => `Start with ${p.start} hearts, max ${p.max}, eliminated below ${p.min} (banned ${p.banMinutes} min); /withdraw heart items`,
    commands: [
      { name: "withdraw", desc: "Turn hearts into items", usage: "/withdraw [amount]", perm: "lifesteal.withdraw" },
      { name: "hearts", desc: "Check hearts", usage: "/hearts [player]", perm: "lifesteal.hearts" },
      { name: "lifesteal", desc: "Lifesteal admin", usage: "/lifesteal <sethearts|addhearts|reset|revive|giveheart> <player> [amount]", perm: "admin" },
    ],
    permissions: [
      { node: "lifesteal.withdraw", desc: "Withdraw hearts", level: "player" },
      { node: "lifesteal.hearts", desc: "Check hearts", level: "player" },
    ],
    config: (p) => `lifesteal:\n  start-hearts: ${p.start}\n  max-hearts: ${p.max}\n  min-hearts: ${p.min}\n  elimination-ban-minutes: ${p.banMinutes}\n  lose-heart-on-natural-death: ${p.natural}`,
    messages: {
      "heart-gained": ["{p}You stole a heart from {a}{player}{p}! ({a}{hearts}{p} hearts)", "{a}{player}{p} からハートを奪いました！（{a}{hearts}{p}）"],
      "heart-lost": ["&cYou lost a heart. ({a}{hearts}&c left)", "&cハートを1つ失いました。（残り {a}{hearts}&c）"],
      "heart-max-item": ["{p}You're at max hearts, so you got a Heart item instead.", "{p}ハートが最大のため、ハートアイテムを受け取りました。"],
      "heart-at-max": ["&cYou already have the maximum of {a}{max}&c hearts.", "&cハートは最大 {a}{max}&c です。"],
      "heart-redeemed": ["{p}+1 heart! You now have {a}{hearts}{p}.", "{p}ハート+1！現在 {a}{hearts}{p}。"],
      withdrawn: ["{p}Withdrew {a}{amount}{p} heart(s). You have {a}{hearts}{p} left.", "{a}{amount}{p} 個のハートを取り出しました。残り {a}{hearts}{p}。"],
      "withdraw-too-many": ["&cYou must keep at least {a}{min}&c heart(s).", "&cハートは最低 {a}{min}&c 個残す必要があります。"],
      "hearts-info": ["{a}{player}{p} has {a}{hearts}{p}/{max} hearts.", "{a}{player}{p} のハート: {a}{hearts}{p}/{max}"],
      "hearts-updated": ["{p}{player} now has {a}{hearts}{p} hearts.", "{p}{player} のハートを {a}{hearts}{p} にしました。"],
      "heart-item-name": ["&c&l❤ Heart", "&c&l❤ ハート"],
      "heart-item-lore": ["&7Right-click to gain a heart", "&7右クリックでハート+1"],
      "eliminated-broadcast": ["&4{player} ran out of hearts and was eliminated!", "&4{player} はハートを失い脱落しました！"],
      "eliminated-kick": ["&cYou ran out of hearts.\n&7You can return in {time}.", "&cハートがなくなりました。\n&7{time} 後に戻れます。"],
    },
  },
  {
    id: "economy",
    title: "Economy",
    className: "EconomyModule",
    match: /economy|\bcoins?\b|\bmoney\b|\bbalance\b|\/pay\b|baltop|\bcurrency\b|お金|コイン/i,
    params(t) {
      const symbol = /coins?/i.test(t) ? "⛃" : /gems?/i.test(t) ? "◆" : "$";
      return {
        symbol,
        start: clamp(num(t, /start(?:s|ing)?\s*(?:balance|with|at)?\D{0,10}(\d+)/i), 0, 1e9, 100),
        mob: clamp(num(t, /(\d+(?:\.\d+)?)\s*(?:coins?|money|\$)?\s*(?:per|for (?:each|every|a))\s*(?:mob|kill|monster)/i), 0, 1e6, 2),
        player: clamp(num(t, /(\d+(?:\.\d+)?)\s*(?:coins?|money|\$)?\s*(?:per|for (?:each|every|a))\s*player/i), 0, 1e6, 0),
      };
    },
    describe: (p) => `/balance, /pay, /baltop, /eco; start with ${p.symbol}${p.start}, ${p.symbol}${p.mob} per mob kill`,
    commands: [
      { name: "balance", desc: "Check a balance", usage: "/balance [player]", perm: "economy", aliases: ["bal", "money"] },
      { name: "pay", desc: "Pay another player", usage: "/pay <player> <amount>", perm: "economy" },
      { name: "baltop", desc: "Richest players", usage: "/baltop", perm: "economy" },
      { name: "eco", desc: "Economy admin", usage: "/eco <give|take|set> <player> <amount>", perm: "admin" },
    ],
    permissions: [{ node: "economy", desc: "Use the economy", level: "player" }],
    config: (p) => `economy:\n  currency-symbol: ${q(p.symbol)}\n  starting-balance: ${p.start}\n  min-payment: 1\n  default-mob-reward: ${p.mob}\n  player-kill-reward: ${p.player}\n  mob-rewards:\n    ZOMBIE: ${p.mob}\n    SKELETON: ${p.mob}\n    CREEPER: ${Math.round(p.mob * 1.5 * 100) / 100}\n    ENDERMAN: ${p.mob * 3}\n    WITHER: ${p.mob * 100}\n    ENDER_DRAGON: ${p.mob * 250}`,
    messages: {
      balance: ["{a}{player}{p}'s balance: {a}{balance}", "{a}{player}{p} の残高: {a}{balance}"],
      paid: ["{p}You paid {a}{amount}{p} to {a}{player}{p}.", "{a}{player}{p} に {a}{amount}{p} を支払いました。"],
      "received-payment": ["{p}You received {a}{amount}{p} from {a}{player}{p}.", "{a}{player}{p} から {a}{amount}{p} を受け取りました。"],
      "not-enough-money": ["&cYou don't have enough money. Balance: {a}{balance}", "&c所持金が足りません。残高: {a}{balance}"],
      "money-earned": ["{a}+{amount}", "{a}+{amount}"],
      "baltop-header": ["{p}&lRichest players", "{p}&l所持金ランキング"],
      "baltop-title": ["&8Richest players", "&8所持金ランキング"],
    },
  },
  {
    id: "combat",
    title: "Combat tag",
    className: "CombatModule",
    match: /combat[- ]?(tag|log|logging|timer)|pvp tag|tagged (in|for) combat|logs? out (while|during|in) (combat|a fight)|戦闘/i,
    params(t) {
      const cmds = [...t.matchAll(/\/([a-z]{2,16})/gi)].map((m) => m[1].toLowerCase()).filter((c) => c !== "combat");
      return {
        seconds: clamp(near(t, /tag|combat|for/) ?? duration(t), 3, 600, 15),
        blocked: cmds.length ? [...new Set(cmds)] : ["spawn", "home", "tpa", "tpaccept", "warp", "back", "fly"],
        pearls: !/allow (ender )?pearls/i.test(t),
        killOnLogout: !/(don'?t|no) (kill|punish)/i.test(t),
      };
    },
    describe: (p) => `${p.seconds}s combat tag, blocks /${p.blocked.join(", /")}${p.pearls ? " and ender pearls" : ""}${p.killOnLogout ? ", combat loggers die" : ""}`,
    commands: [{ name: "combat", desc: "Check your combat tag", usage: "/combat", perm: null }],
    permissions: [{ node: "combat.bypass", desc: "Never get combat tagged", level: "op" }],
    config: (p) => `combat:\n  tag-seconds: ${p.seconds}\n  block-ender-pearls: ${p.pearls}\n  kill-on-logout: ${p.killOnLogout}\n  disable-flight: true\n  blocked-commands:\n${p.blocked.map((c) => `    - ${q(c)}`).join("\n")}`,
    messages: {
      "combat-tagged": ["&cYou're in combat! Don't log out for {a}{time}s&c.", "&c戦闘中です！{a}{time}秒&c 間ログアウトしないでください。"],
      "combat-status": ["&cIn combat: {a}{time}s", "&c戦闘中: {a}{time}秒"],
      "combat-untagged": ["{p}You're no longer in combat.", "{p}戦闘状態が解除されました。"],
      "combat-blocked": ["&cYou can't do that in combat ({a}{time}s&c).", "&c戦闘中はできません（{a}{time}秒&c）。"],
      "combat-logged": ["&4{player} logged out during combat and died.", "&4{player} が戦闘中にログアウトし死亡しました。"],
      "combat-check-tagged": ["&cYou're in combat for {a}{time}s&c.", "&c戦闘中です（残り {a}{time}秒&c）。"],
      "combat-check-safe": ["{p}You're not in combat.", "{p}戦闘状態ではありません。"],
    },
  },
  {
    id: "items",
    title: "Custom ability items",
    className: "AbilityItemsModule",
    match: /custom (items?|weapons?|swords?|tools?)|\bweapons?\b|\bswords?\b|abilit(y|ies)|right[- ]click|\bblade\b|\bscythe\b|\bspear\b|\bwand\b|\bstaff\b|\bkatana\b|\bdagger\b|\bhammer\b|\bbow\b|武器|剣|能力/i,
    params: (t, full) => ({ items: parseItems(full) }),
    describe: (p) => `${p.items.length} item(s): ${p.items.map((i) => `${i.name} (${i.ability}, ${i.trigger}${i.every > 1 ? ` every ${i.every} hits` : ""}, ${i.cooldown}s)`).join("; ")}`,
    commands: [],
    permissions: [],
    config: (p) => `items:\n${p.items.map((i) => `  ${i.id}:
    name: ${q(i.color + i.name)}
    material: ${i.material}
    ability: ${i.ability}
    trigger: ${i.trigger}
    every-hits: ${i.every}
    cooldown-seconds: ${i.cooldown}
    power: ${i.power}
    duration-seconds: ${i.duration}
    radius: ${i.radius}
    range: 20
    bonus-damage: ${i.bonus}
    unbreakable: true
    announce: true
    lore:
${i.lore.map((l) => `      - ${q(l)}`).join("\n")}`).join("\n")}`,
    messages: {
      "ability-used": ["{a}{item}{p} activated!", "{a}{item}{p} 発動！"],
      "ability-cooldown": ["{item}&c is recharging: {a}{time}", "{item}&c はクールダウン中: {a}{time}"],
      "item-given": ["{p}Gave {a}{item}{p} to {a}{player}{p}.", "{a}{player}{p} に {a}{item}{p} を渡しました。"],
      "item-not-found": ["&cNo item called {a}{item}&c. See {a}items&c.", "&c{a}{item}&c というアイテムはありません。"],
      "items-list": ["{p}Items: &f{items}", "{p}アイテム: &f{items}"],
    },
  },
  {
    id: "doubledrops",
    title: "Double ore drops",
    className: "DoubleDropsModule",
    match: /double (ore |the )?drops?|double ores?|triple (ore |the )?drops?|more ores?|ore drops?|ore multiplier/i,
    params: (t) => ({
      chance: clamp(percent(t), 0.1, 100, 25),
      multiplier: /triple/i.test(t) ? 3 : clamp(num(t, /(\d+)x/i), 2, 10, 2),
    }),
    describe: (p) => `${p.chance}% chance of ${p.multiplier}x drops from ores mined with a pickaxe`,
    commands: [],
    permissions: [],
    config: (p) => `double-drops:\n  chance-percent: ${p.chance}\n  multiplier: ${p.multiplier}\n  require-pickaxe: true\n  ignore-silk-touch: true`,
    messages: { "double-drops": ["{a}{multiplier}x drops!", "{a}{multiplier}倍ドロップ！"] },
  },
  {
    id: "join",
    title: "Join messages",
    className: "JoinModule",
    match: /join messages?|welcome|first join|quit messages?|leave messages?|\bmotd\b|when (a )?players? (join|leave)s?|参加メッセージ|ようこそ/i,
    params(t) {
      const quoted = [...t.matchAll(/"([^"]{3,80})"/g)].map((m) => m[1]);
      return { motd: quoted.slice(0, 5), title: !/no title/i.test(t) };
    },
    describe: (p) => `Custom join/quit/first-join messages${p.title ? ", welcome title" : ""}${p.motd.length ? `, ${p.motd.length} MOTD line(s)` : ""}`,
    commands: [],
    permissions: [],
    config: (p) => `join:\n  welcome-title: ${p.title}\n  motd:\n${(p.motd.length ? p.motd : ["&7Welcome, &f{player}&7! &a{online}&7 online."]).map((l) => `    - ${q(l)}`).join("\n")}`,
    messages: {
      join: ["&8[&a+&8] &7{player}", "&8[&a+&8] &7{player}"],
      quit: ["&8[&c-&8] &7{player}", "&8[&c-&8] &7{player}"],
      "first-join": ["{a}&lWelcome {player}{p} to the server! &7(#{count})", "{a}&l{player}{p} さんが初参加しました！ &7(#{count})"],
      "welcome-title": ["{p}&lWelcome", "{p}&lようこそ"],
      "welcome-subtitle": ["&7{player}", "&7{player}"],
    },
  },
  {
    id: "announcer",
    title: "Auto announcements",
    className: "AnnouncerModule",
    match: /announce(ments?|r)?|auto[- ]?(broadcast|messages?)|broadcasts? (a )?(message|tip)s?|tips? every|お知らせ/i,
    params(t) {
      const quoted = [...t.matchAll(/"([^"]{3,140})"/g)].map((m) => m[1]);
      return {
        interval: clamp(near(t, /every|interval/), 10, 86400, 300),
        random: /random/i.test(t),
        messages: quoted.length ? quoted : ["&eTip: &7Use &f/help&7 to see commands.", "&eTip: &7Be nice to other players!", "&eTip: &7Report bugs to staff."],
      };
    },
    describe: (p) => `${p.messages.length} announcement(s) every ${p.interval}s${p.random ? " in random order" : ""}`,
    commands: [],
    permissions: [],
    config: (p) => `announcer:\n  interval-seconds: ${p.interval}\n  random: ${p.random}\n  prefix: '&6&l» &r'\n  messages:\n${p.messages.map((m) => `    - ${q(m)}`).join("\n")}`,
    messages: {},
  },
  {
    id: "stats",
    title: "Stats & scoreboard",
    className: "StatsModule",
    match: /\bstats\b|statistics|kill ?streaks?|\bk\/?d\b|kills and deaths|leaderboard|scoreboard|sidebar|統計|キル/i,
    params: (t) => ({
      board: /scoreboard|sidebar/i.test(t),
      streakEvery: clamp(num(t, /(?:streak|every)\D{0,10}(\d+)\s*kills?/i), 0, 100, 5),
    }),
    describe: (p) => `Kills, deaths, K/D and streaks with /stats and /topkills${p.board ? ", plus a sidebar scoreboard" : ""}`,
    commands: [
      { name: "stats", desc: "View stats", usage: "/stats [player]", perm: "stats" },
      { name: "topkills", desc: "Top killers", usage: "/topkills", perm: "stats" },
    ],
    permissions: [{ node: "stats", desc: "View stats", level: "player" }],
    config: (p) => `stats:\n  announce-streak-every: ${p.streakEvery}\nscoreboard:\n  enabled: ${p.board}\n  update-ticks: 40\n  title: '&a&lSTATS'\n  lines:\n    - '&7'\n    - '&fKills: &a{kills}'\n    - '&fDeaths: &c{deaths}'\n    - '&fK/D: &e{kdr}'\n    - '&fStreak: &6{streak}'\n    - '&8'\n    - '&fOnline: &b{online}'`,
    messages: {
      stats: ["{a}{player}{p}: Kills {a}{kills}{p} · Deaths {a}{deaths}{p} · K/D {a}{kdr}{p} · Streak {a}{streak}{p} (best {best})", "{a}{player}{p}: キル {a}{kills}{p} · デス {a}{deaths}{p} · K/D {a}{kdr}{p} · 連続キル {a}{streak}{p}（最高 {best}）"],
      streak: ["&6&l{player} is on a {streak} kill streak!", "&6&l{player} が {streak} 連続キル中！"],
      "streak-ended": ["&c{player} ended {victim}'s {streak} kill streak!", "&c{player} が {victim} の {streak} 連続キルを止めました！"],
      "topkills-header": ["{p}&lTop killers", "{p}&lキルランキング"],
    },
  },
  {
    id: "bounties",
    title: "Bounties",
    className: "BountyModule",
    match: /bount(y|ies)|懸賞金/i,
    params(t) {
      const items = { diamond: "DIAMOND", emerald: "EMERALD", gold: "GOLD_INGOT", iron: "IRON_INGOT", netherite: "NETHERITE_INGOT" };
      const found = Object.keys(items).find((k) => new RegExp(k, "i").test(t));
      return { currency: items[found] || "DIAMOND", min: clamp(num(t, /min(?:imum)?\D{0,10}(\d+)/i), 1, 10000, 1) };
    },
    describe: (p) => `/bounty and /bounties paid in ${p.currency.toLowerCase().replace("_", " ")} (min ${p.min})`,
    commands: [
      { name: "bounty", desc: "Place a bounty", usage: "/bounty <player> <amount>", perm: "bounties" },
      { name: "bounties", desc: "List bounties", usage: "/bounties", perm: "bounties" },
    ],
    permissions: [{ node: "bounties", desc: "Use bounties", level: "player" }],
    config: (p) => `bounties:\n  currency-item: ${p.currency}\n  minimum: ${p.min}`,
    messages: {
      "bounty-placed": ["&c{player} put a bounty of {a}{amount}&c on {target}! Total: {a}{total}", "&c{player} が {target} に {a}{amount}&c の懸賞金をかけました！合計 {a}{total}"],
      "bounty-claimed": ["&6{player} claimed {target}'s bounty of {amount}!", "&6{player} が {target} の懸賞金 {amount} を獲得しました！"],
      "bounty-too-small": ["&cThe minimum bounty is {a}{min}&c.", "&c懸賞金の最低額は {a}{min}&c です。"],
      "bounty-cannot-afford": ["&cYou need {a}{amount} {item}&c in your inventory.", "&cインベントリに {a}{item} {amount}個&c が必要です。"],
      "bounty-none": ["&7There are no active bounties.", "&7懸賞金はありません。"],
      "bounty-header": ["{p}&lMost wanted", "{p}&l指名手配"],
      "bounties-title": ["&8Most wanted", "&8指名手配"],
    },
  },
  {
    id: "graves",
    title: "Death chests",
    className: "DeathChestModule",
    match: /death ?chests?|\bgraves?\b|gravestones?|tombstones?|items? (go|goes|are put|stored) (in|into) a chest|墓/i,
    params: (t) => ({ minutes: clamp(Math.round((near(t, /protect|lock|owner|only/) ?? duration(t) ?? 600) / 60), 0, 1440, 10) }),
    describe: (p) => `Items go into a chest on death, locked to the owner for ${p.minutes} min`,
    commands: [],
    permissions: [{ node: "graves.bypass", desc: "Open anyone's death chest", level: "op" }],
    config: (p) => `graves:\n  protection-minutes: ${p.minutes}`,
    messages: {
      "grave-created": ["{p}Your items are in a chest at {a}{coords}{p} (locked for {minutes} min).", "{p}アイテムは {a}{coords}{p} のチェストにあります（{minutes}分間ロック）。"],
      "grave-locked": ["&cThis death chest belongs to someone else.", "&cこのチェストは他のプレイヤーのものです。"],
      "grave-emptied": ["&7Death chest emptied.", "&7チェストが空になりました。"],
    },
  },
  {
    id: "staffchat",
    title: "Staff chat",
    className: "StaffChatModule",
    match: /staff ?chat|admin chat|\/sc\b|スタッフチャット/i,
    params: () => ({}),
    describe: () => "/staffchat (alias /sc) with toggle mode and staff join alerts",
    commands: [{ name: "staffchat", desc: "Talk in staff chat", usage: "/staffchat <message|toggle>", perm: "staffchat", aliases: ["sc"] }],
    permissions: [{ node: "staffchat", desc: "Read and use staff chat", level: "op" }],
    config: () => "staffchat:\n  announce-staff-join: true",
    messages: {
      "staffchat-format": ["&d[Staff] &f{player}&7: &d{message}", "&d[スタッフ] &f{player}&7: &d{message}"],
      "staffchat-on": ["{p}Staff chat toggled {a}on{p}.", "{p}スタッフチャットを{a}オン{p}にしました。"],
      "staffchat-off": ["{p}Staff chat toggled {a}off{p}.", "{p}スタッフチャットを{a}オフ{p}にしました。"],
      "staff-joined": ["&d{player} joined the server.", "&d{player} がサーバーに参加しました。"],
    },
  },
];

// ---------- custom item parsing ----------

const ABILITIES = [
  ["dash", /dash|leap|lunge|charge forward|launch(es)? (you|the player|forward)/i],
  ["blink", /teleport|blink|void|warp|ender|where (it|they|the arrow) lands?/i],
  ["lightning", /lightning|thunder|smite|storm|雷/i],
  ["freeze", /freez|frost|\bice\b|icy|slow|snow|氷/i],
  ["blast", /explo|blast|boom|bomb|meteor|爆/i],
  ["fire", /\bfire\b|flame|burn|blaze|ignite|inferno|炎/i],
  ["heal", /heal|regen|life ?steal|restore|vampir|drain/i],
  ["poison", /poison|venom|toxic|毒/i],
  ["wither", /wither|decay|curse/i],
  ["launch", /launch|knock(s)? (them |enemies )?up|uppercut|toss|into the air/i],
  ["push", /push|knockback|gust|\bwind\b|shockwave|repel/i],
  ["shield", /shield|resist|protect|armor|barrier|guard/i],
  ["speed", /speed|swift|haste|sprint|fast/i],
  ["shadow", /invisib|shadow|vanish|stealth|ninja/i],
];

const MATERIALS = [
  [/scythe|reaper|sickle/i, "NETHERITE_HOE"],
  [/axe|hatchet/i, "DIAMOND_AXE"],
  [/crossbow/i, "CROSSBOW"],
  [/\bbow\b/i, "BOW"],
  [/spear|trident|lance|pike/i, "TRIDENT"],
  [/staff|wand|rod|scepter/i, "BLAZE_ROD"],
  [/hammer|mace/i, "IRON_AXE"],
  [/dagger|knife/i, "IRON_SWORD"],
  [/shield/i, "SHIELD"],
  [/pickaxe/i, "DIAMOND_PICKAXE"],
  [/katana|blade|sword|saber|sabre|edge/i, "NETHERITE_SWORD"],
];

const COLORS_BY_ABILITY = { dash: "&f", blink: "&5", lightning: "&e", freeze: "&b", blast: "&c", fire: "&6", heal: "&a", poison: "&2", wither: "&8", launch: "&f", push: "&7", shield: "&9", speed: "&b", shadow: "&8" };
const STOP = new Set(["The", "A", "An", "Each", "Every", "Players", "Player", "When", "If", "Admin", "Admins", "Give", "Weapons", "Items", "Five", "Four", "Three", "Two", "One", "Six", "Seven", "Eight", "Right", "Left", "Custom", "Paper", "Spigot", "Minecraft", "Use", "Uses", "With", "Add", "Make"]);

function abilityOf(text, fallback = "dash") {
  for (const [name, re] of ABILITIES) if (re.test(text)) return name;
  return fallback;
}

function slugId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 32) || "item";
}

export function parseItems(text) {
  const re = /\b([A-Z][a-zA-Z']+(?:\s+(?:of\s+(?:the\s+)?)?[A-Z][a-zA-Z']+){0,3})\s*(\(|:|—|–|-\s)/g;
  const found = [];
  let m;
  while ((m = re.exec(text))) {
    const name = m[1].trim();
    if (STOP.has(name.split(/\s+/)[0]) && name.split(/\s+/).length === 1) continue;
    if (found.some((f) => f.name === name)) continue;
    found.push({ name, start: m.index, bodyStart: m.index + m[0].length });
  }
  const items = found.map((f, i) => {
    const end = found[i + 1] ? found[i + 1].start : Math.min(text.length, f.bodyStart + 260);
    const body = text.slice(f.bodyStart, end);
    return buildItem(f.name, body);
  }).filter((it) => it.material);
  if (items.length) return items.slice(0, 20);
  // No named items: build one from the overall description.
  const ability = abilityOf(text);
  const base = { dash: "Wind", blink: "Void", lightning: "Thunder", freeze: "Frost", blast: "Blast", fire: "Blaze", heal: "Life", poison: "Venom", wither: "Wither", launch: "Sky", push: "Gale", shield: "Guardian", speed: "Swift", shadow: "Shadow" }[ability];
  const kind = (MATERIALS.find(([r]) => r.test(text)) || [null, "NETHERITE_SWORD"])[1];
  const noun = { NETHERITE_HOE: "Scythe", DIAMOND_AXE: "Axe", BOW: "Bow", CROSSBOW: "Crossbow", TRIDENT: "Spear", BLAZE_ROD: "Staff", IRON_AXE: "Hammer", IRON_SWORD: "Dagger", SHIELD: "Shield", DIAMOND_PICKAXE: "Pickaxe", NETHERITE_SWORD: "Blade" }[kind];
  return [buildItem(`${base} ${noun}`, text)];
}

function wrap(text, width) {
  const lines = [];
  let line = "";
  for (const word of String(text).split(/\s+/)) {
    if ((line + " " + word).trim().length > width && line) {
      lines.push(line);
      line = word;
    } else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  if (lines.length) lines[0] = lines[0].charAt(0).toUpperCase() + lines[0].slice(1);
  return lines;
}

function buildItem(name, body) {
  const material = (MATERIALS.find(([r]) => r.test(name)) || MATERIALS.find(([r]) => r.test(body)) || [null, "NETHERITE_SWORD"])[1];
  let ability = abilityOf(body, abilityOf(name));
  const isBow = material === "BOW" || material === "CROSSBOW";
  const everyM = body.match(/every\s*(\d+)(?:st|nd|rd|th)?\s*hit/i);
  let trigger = /right[- ]?click|activate|press|use it/i.test(body) ? "right-click"
    : /on hit|when (you )?hit|hits? (an? )?(enemy|target|player|mob)|every\s*\d+/i.test(body) ? "hit"
      : ["fire", "poison", "wither", "heal", "lightning"].includes(ability) ? "hit" : "right-click";
  if (isBow) trigger = "arrow-hit";
  if (isBow && ability === "dash") ability = "blink";
  const cd = near(body, /cooldown|recharge|cd/);
  const durS = near(body, /for|lasts?/);
  const hearts = num(body, /(\d+(?:\.\d+)?)\s*hearts?/i);
  const blocks = num(body, /(\d+)\s*blocks?/i);
  const desc = body.replace(/^[\s(:—–-]+/, "").replace(/\)\s*,?\s*$/, "").split(/[.;)]/)[0].trim();
  return {
    id: slugId(name),
    name,
    color: COLORS_BY_ABILITY[ability] || "&b",
    material,
    ability,
    trigger,
    every: everyM ? Math.max(1, parseInt(everyM[1], 10)) : 1,
    cooldown: clamp(cd, 0, 3600, trigger === "hit" ? 0 : 10),
    power: ability === "heal" && hearts ? hearts : ability === "dash" && blocks ? Math.round((blocks / 8) * 10) / 10 : 1,
    duration: clamp(durS && durS < 120 ? durS : null, 1, 120, 4),
    radius: clamp(ability === "dash" ? null : blocks, 1, 30, 5),
    bonus: 0,
    lore: [...wrap(desc || `Ability: ${ability}`, 38).slice(0, 3).map((l) => `&7${l}`), `&8${trigger === "right-click" ? "Right-click" : trigger === "arrow-hit" ? "Arrow hit" : "On hit"} · ${ability}`],
  };
}
