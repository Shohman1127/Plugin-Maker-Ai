// Rule parser: turns plain-English sentences into { trigger, conditions, actions }.
// "When a player breaks diamond ore, give them 5 emeralds and strike lightning (20% chance)."
// "/smite <player> strikes lightning on the target. Admins only."
// "Every 10 minutes give everyone a golden apple."  "Disable fall damage."

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { near, duration, percent } from "./catalog.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA = JSON.parse(fs.readFileSync(path.join(DIR, "data", "minecraft.json"), "utf8"));
const MATERIALS = new Set(DATA.materials);
const ENTITIES = new Set(DATA.entities);
const NOT_ITEMS = new Set(["AIR", "CAVE_AIR", "VOID_AIR", "LIGHT", "FIRE", "SOUL_FIRE", "WATER", "LAVA", "TARGET", "MOVING_PISTON", "STRUCTURE_VOID", "PISTON_HEAD", "TEST_BLOCK", "TEST_INSTANCE_BLOCK", "PLAYER_WALL_HEAD", "SPAWNER", "VAULT", "COMMAND_BLOCK"]);
const NOT_MOBS = new Set(["ITEM", "EXPERIENCE_ORB", "AREA_EFFECT_CLOUD", "MARKER", "INTERACTION", "BLOCK_DISPLAY", "ITEM_DISPLAY", "TEXT_DISPLAY", "FALLING_BLOCK", "LIGHTNING_BOLT", "FISHING_BOBBER", "UNKNOWN", "PLAYER"]);

const WORD_NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100, "a few": 3, some: 3, several: 5, few: 3, couple: 2, "a couple of": 2, dozen: 12, "a dozen": 12, stack: 64, "a stack of": 64 };

const ITEM_SYNONYMS = {
  gapple: "GOLDEN_APPLE", gapples: "GOLDEN_APPLE", "god apple": "ENCHANTED_GOLDEN_APPLE", "god apples": "ENCHANTED_GOLDEN_APPLE",
  "notch apple": "ENCHANTED_GOLDEN_APPLE", "notch apples": "ENCHANTED_GOLDEN_APPLE", "enchanted apple": "ENCHANTED_GOLDEN_APPLE",
  pearl: "ENDER_PEARL", pearls: "ENDER_PEARL", steak: "COOKED_BEEF", steaks: "COOKED_BEEF", food: "COOKED_BEEF",
  wood: "OAK_LOG", log: "OAK_LOG", logs: "OAK_LOG", planks: "OAK_PLANKS", gold: "GOLD_INGOT", iron: "IRON_INGOT",
  netherite: "NETHERITE_INGOT", copper: "COPPER_INGOT", "xp bottle": "EXPERIENCE_BOTTLE", "xp bottles": "EXPERIENCE_BOTTLE",
  "exp bottle": "EXPERIENCE_BOTTLE", "exp bottles": "EXPERIENCE_BOTTLE", totem: "TOTEM_OF_UNDYING", totems: "TOTEM_OF_UNDYING",
  cobble: "COBBLESTONE", web: "COBWEB", webs: "COBWEB", cobwebs: "COBWEB", bed: "RED_BED", beds: "RED_BED", wool: "WHITE_WOOL",
  "fire charge": "FIRE_CHARGE", "fire charges": "FIRE_CHARGE", "wind charge": "WIND_CHARGE", "wind charges": "WIND_CHARGE",
  crystal: "END_CRYSTAL", crystals: "END_CRYSTAL", "end crystals": "END_CRYSTAL", anchor: "RESPAWN_ANCHOR", "respawn anchors": "RESPAWN_ANCHOR",
  "golden carrots": "GOLDEN_CARROT", carrots: "CARROT", potatoes: "POTATO", "nether stars": "NETHER_STAR", "ender eyes": "ENDER_EYE",
  "eyes of ender": "ENDER_EYE", "eye of ender": "ENDER_EYE", "stack of diamonds": "DIAMOND", rocket: "FIREWORK_ROCKET", rockets: "FIREWORK_ROCKET",
  fireworks: "FIREWORK_ROCKET", firework: "FIREWORK_ROCKET", "sword": "IRON_SWORD", "pickaxe": "IRON_PICKAXE", "bow": "BOW",
};
const BLOCK_GROUPS = [
  [/\b(any |all |an? )?ores?\b/, "#ORE"], [/\b(any |all )?logs?\b|\btrees?\b|\bwood\b/, "#LOG"], [/\bleaves\b/, "#LEAVES"],
  [/\b(any |all |a )?blocks?\b|\banything\b/, "#ANY"], [/\bcrops?\b|\bwheat\b/, "WHEAT"],
];
const MOB_SYNONYMS = {
  mob: "#HOSTILE", mobs: "#HOSTILE", monster: "#HOSTILE", monsters: "#HOSTILE", "hostile mob": "#HOSTILE", "hostile mobs": "#HOSTILE",
  enemy: "#HOSTILE", enemies: "#HOSTILE", animal: "#ANIMAL", animals: "#ANIMAL", "passive mob": "#ANIMAL", "passive mobs": "#ANIMAL",
  creature: "#ANY", creatures: "#ANY", entity: "#ANY", entities: "#ANY", anything: "#ANY", player: "#PLAYER", players: "#PLAYER",
  "zombie pigman": "ZOMBIFIED_PIGLIN", "zombie pigmen": "ZOMBIFIED_PIGLIN", "pig zombie": "ZOMBIFIED_PIGLIN", dragon: "ENDER_DRAGON",
  "the dragon": "ENDER_DRAGON", golem: "IRON_GOLEM", golems: "IRON_GOLEM", "the wither": "WITHER", boss: "#BOSS", bosses: "#BOSS",
};

export const EFFECTS = [
  ["speed", /\b(speed|swiftness|fast(er)?)\b/], ["slowness", /\b(slowness|slow(ed|s)?)\b/], ["haste", /\bhaste\b/],
  ["mining_fatigue", /mining fatigue/], ["strength", /\bstrength\b/], ["instant_health", /instant health/],
  ["instant_damage", /instant damage|harming/], ["jump_boost", /jump ?boost|\bjump\b|leaping/], ["nausea", /\bnausea\b|confusion/],
  ["regeneration", /\bregen(eration)?\b/], ["resistance", /\bresistance\b(?! to fire)/], ["fire_resistance", /fire resistance|fire res\b/],
  ["water_breathing", /water breathing/], ["invisibility", /\binvisib(ility|le)\b/], ["blindness", /\bblind(ness|ed)?\b/],
  ["night_vision", /night vision/], ["hunger", /\bhunger effect\b/], ["weakness", /\bweakness\b/], ["poison", /\bpoison(ed)?\b/],
  ["wither", /\bwither effect\b|\bwithering\b/], ["health_boost", /health boost/], ["absorption", /\babsorption\b|extra hearts/],
  ["saturation", /\bsaturation\b/], ["glowing", /\bglow(ing|s)?\b/], ["levitation", /\blevitat(e|ion|es)\b|float/],
  ["luck", /\bluck\b/], ["slow_falling", /slow fall(ing)?/], ["dolphins_grace", /dolphin'?s grace/], ["darkness", /\bdarkness\b/],
  ["conduit_power", /conduit power/],
];
const NEGATIVE_EFFECTS = new Set(["slowness", "mining_fatigue", "instant_damage", "nausea", "blindness", "hunger", "weakness", "poison", "wither", "levitation", "darkness", "glowing"]);
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };

const PARTICLES = [
  ["HEART", /hearts? particles?|heart effect|love/], ["FLAME", /flame|fire particles|burning particles/], ["PORTAL", /portal|purple/],
  ["TOTEM_OF_UNDYING", /totem/], ["HAPPY_VILLAGER", /green|happy|sparkle/], ["END_ROD", /end rod|white|magic/], ["SNOWFLAKE", /snow|ice|frost/],
  ["CLOUD", /cloud|smoke|dust/], ["NOTE", /note|music/], ["CRIT", /crit/], ["SOUL_FIRE_FLAME", /soul/], ["ELECTRIC_SPARK", /spark|electric/],
];
const SOUNDS = [
  ["entity.lightning_bolt.thunder", /thunder|lightning sound/], ["entity.generic.explode", /explosion sound|boom sound/],
  ["block.anvil.land", /anvil/], ["block.bell.use", /\bbell\b/], ["block.note_block.pling", /pling|ding|chime|beep/],
  ["entity.ender_dragon.growl", /dragon|roar/], ["entity.wither.spawn", /wither sound/], ["ui.toast.challenge_complete", /challenge|achievement|victory/],
  ["entity.villager.no", /villager|\bno sound\b|error/], ["entity.experience_orb.pickup", /xp sound|orb/],
];

// ---------- vocabulary lookup ----------

function words(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
}

function singulars(w) {
  const out = [w];
  if (/ies$/.test(w)) out.push(w.slice(0, -3) + "y");
  if (/(ches|shes|xes|sses|oes)$/.test(w)) out.push(w.slice(0, -2));
  if (/s$/.test(w)) out.push(w.slice(0, -1));
  if (/men$/.test(w)) out.push(w.slice(0, -3) + "man");
  return out;
}

/** Finds the first item/block in the text. Returns { id, index, count } or null. */
export function findMaterial(text, { blocksOnly = false } = {}) {
  const ws = words(text);
  for (let start = 0; start < ws.length; start++) {
    for (let n = Math.min(5, ws.length - start); n >= 1; n--) {
      const phrase = ws.slice(start, start + n);
      const joined = phrase.join(" ");
      if (ITEM_SYNONYMS[joined] && !blocksOnly) return { id: ITEM_SYNONYMS[joined], index: start, words: n };
      const last = phrase[phrase.length - 1];
      for (const lastForm of singulars(last)) {
        const id = [...phrase.slice(0, -1), lastForm].join("_").toUpperCase();
        if (MATERIALS.has(id) && !NOT_ITEMS.has(id)) return { id, index: start, words: n };
      }
    }
  }
  return null;
}

export function findBlock(text) {
  const m = findMaterial(text, { blocksOnly: true });
  const low = text.toLowerCase();
  if (m) return m.id;
  for (const [re, id] of BLOCK_GROUPS) if (re.test(low)) return id;
  return null;
}

/** Finds the first mob in the text. */
export function findEntity(text) {
  const ws = words(text);
  for (let start = 0; start < ws.length; start++) {
    for (let n = Math.min(4, ws.length - start); n >= 1; n--) {
      const phrase = ws.slice(start, start + n);
      const joined = phrase.join(" ");
      if (MOB_SYNONYMS[joined]) return MOB_SYNONYMS[joined];
      const last = phrase[phrase.length - 1];
      for (const lastForm of singulars(last)) {
        const id = [...phrase.slice(0, -1), lastForm].join("_").toUpperCase();
        if (ENTITIES.has(id) && !NOT_MOBS.has(id)) return id;
      }
    }
  }
  return null;
}

function countBefore(text, index) {
  const ws = words(text);
  const prev = ws.slice(Math.max(0, index - 3), index).join(" ");
  const n = prev.match(/(\d+)\s*(x\s*)?$/);
  if (n) return parseInt(n[1], 10);
  for (const [w, v] of Object.entries(WORD_NUM).sort((a, b) => b[0].length - a[0].length)) {
    if (new RegExp(`(^|\\s)${w}(\\s+of)?$`).test(prev)) return v;
  }
  return 1;
}

const nice = (id) => id.startsWith("#") ? { "#ORE": "any ore", "#LOG": "any log", "#LEAVES": "leaves", "#ANY": "anything", "#HOSTILE": "a hostile mob", "#ANIMAL": "an animal", "#PLAYER": "a player", "#BOSS": "a boss" }[id] || id : id.toLowerCase().replace(/_/g, " ");

// ---------- clauses ----------

const ACTION_VERBS = "give|gives|giving|reward|rewards|grant|grants|drop|drops|strike|strikes|smite|smites|launch|launches|heal|heals|feed|feeds|send|sends|say|says|tell|tells|broadcast|broadcasts|announce|announces|show|shows|teleport|teleports|spawn|spawns|summon|summons|set|sets|deal|deals|damage|damages|kill|kills|play|plays|explode|explodes|cancel|cancels|prevent|prevents|apply|applies|clear|clears|remove|removes|run|runs|execute|executes|kick|kicks|make|makes|let|lets|allow|allows|toggle|toggles|burn|burns|ignite|ignites|fling|flings|push|pushes|blow|blows|create|creates|freeze|freezes|blind|blinds|poison|poisons";

function splitTrigger(sentence) {
  // "When X, Y" / "Y when X" / "If X then Y"
  const m = sentence.match(/^\s*(?:when(?:ever)?|if|each time|every time|after|once|on)\s+(.+?)(?:,\s*|\s+then\s+|\s+(?=(?:it\s+|they\s+|the server\s+|you\s+)?(?:will\s+)?(?:${ACTION_VERBS})\b))(.+)$/i);
  if (m) return { cause: m[1], effect: m[2] };
  const m2 = sentence.match(/^(.+?)\s+(?:when(?:ever)?|if|each time|every time|after)\s+(.+?)[.!]?$/i);
  if (m2) return { cause: m2[2], effect: m2[1] };
  return { cause: sentence, effect: sentence };
}

// ---------- triggers ----------

const RESTRICT = /\b(can'?t|cannot|can not|not allowed to|unable to|shouldn'?t be able to|prevent(s)?( players)?( from)?|disable[sd]?|disallow|block(s|ed)?|stop(s)?( players)?( from)?|no longer|turn off|never)\b/;

function restriction(low, s) {
  const off = /\b(no|disable[sd]?|prevent|turn off|remove|without|stop)\b/;
  if (/fall damage/.test(low) && (off.test(low) || /(don'?t|doesn'?t|do not|never|no) (take )?fall damage/.test(low))) return { type: "damage", cause: "FALL" };
  const cause = low.match(/\b(fire|lava|drowning|explosion|void|projectile|suffocation|freeze|lightning)\s+damage\b/);
  if (cause && (off.test(low) || /immune/.test(low))) return { type: "damage", cause: cause[1].toUpperCase() };
  if (/\b(no|disable[sd]?|turn off|prevent)\s+(all\s+)?damage\b|invincible|god ?mode for everyone/.test(low)) return { type: "damage", cause: null };
  if (/\bpvp\b/.test(low) && off.test(low) || /players? (can'?t|cannot|can not) (hurt|hit|attack|damage|kill) (each other|other players)/.test(low)) return { type: "attack", target: "#PLAYER" };
  if (/hunger/.test(low) && (off.test(low) || /never (get )?hungry|infinite|unlimited/.test(low)) || /never (get )?hungry|(infinite|unlimited) (food|hunger|saturation)/.test(low)) return { type: "hunger" };
  if (/keep ?inv(entory)?|keep (their |your |all )?(items|inventory) (on|after|when they) (death|die|dying)|don'?t lose (their |your )?items/.test(low)) return { type: "keepinv" };
  if (/explosions? (don'?t|do not|never|can'?t) (break|destroy|damage)|(creepers?|tnt|explosions?) (don'?t|do not|never|can'?t|cannot) (break|destroy|damage|grief)|(no|disable[sd]?|prevent) (creeper |tnt )?(explosion|block) (damage|griefing)|no (creeper )?grief/.test(low)) return { type: "explode" };
  if (/\bspawn(ing)?\b/.test(low) && (off.test(low) || /(don'?t|do not|never|can'?t|cannot) spawn/.test(low))) {
    const e = findEntity(s);
    if (e && e !== "#PLAYER") return { type: "spawn", entity: e };
  }
  if (!RESTRICT.test(low)) return null;
  if (/drop(ping)? (their |any )?items?|throw (away )?items/.test(low)) return { type: "drop" };
  const craft = low.match(/craft(ing)?\s+(.+)/);
  if (craft) { const m = findMaterial(craft[2]); if (m) return { type: "craft", material: m.id }; }
  const bp = low.match(/\b(?<verb>breaking|break|mining|mine|destroying|destroy|placing|place|building with|build with)\s+(?<rest>.+)/);
  if (bp) {
    const parts = bp.groups.rest.split(/\s+or\s+(?=(?:place|break|mine|destroy)\b)/);
    const b = findBlock(parts[0]);
    if (b) {
      const rule = { type: /plac|build/.test(bp.groups.verb) ? "place" : "break", block: b };
      if (parts[1]) {
        const second = parts[1].match(/^(?<verb>place|break|mine|destroy)\s+(?<rest>.+)/);
        const b2 = second && findBlock(second.groups.rest);
        if (b2) rule.also = { type: /place/.test(second.groups.verb) ? "place" : "break", block: b2 };
      }
      return rule;
    }
  }
  const use = low.match(/\b(?<verb>using|use|throwing|throw|eating|eat|drinking|drink|right[- ]?clicking|right[- ]?click)\s+(?<rest>.+)/);
  if (use) {
    const m = findMaterial(use.groups.rest);
    if (m) return { type: /eat|drink/.test(use.groups.verb) ? "consume" : "use", material: m.id };
  }
  return null;
}

function trigger(cause, sentence) {
  const s = cause;
  const low = s.toLowerCase();
  const full = sentence.toLowerCase();

  const bare = sentence.replace(/["“][^"”]*["”]/g, " ");
  const cmd = bare.match(/(?:^|\s|\()\/([a-zA-Z][\w-]{1,30})\b/);
  if (cmd && (/\bcommands?\b/i.test(bare) || /^\s*\(?\//.test(bare) || /^(add|make|create|a|an|the|with)\b/i.test(bare.trim()) || /\b(typing|type|run(ning)?|use|using)\s+\//i.test(bare))) {
    return {
      type: "command",
      name: cmd[1].toLowerCase(),
      targetArg: /<(player|target|name)>|\[(player|target)\]|\b(another|a|target|other|specified|given|any|chosen) player\b|\bon (a |another )?player|\bto (a |another )?player\b|\bthe target\b/.test(full),
      amountArg: /<(amount|number|count|n|times)>|\[(amount|number|count)\]/.test(full),
    };
  }

  const every = full.match(/\bevery\s+((?:\d+(?:\.\d+)?)|a|an|one|two|three|five|ten|fifteen|thirty)?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|ticks?)\b/);
  if (every && !/\bwhen(ever)?\b|\bif\b|\beach time\b|every time\b/.test(full)) {
    const n = every[1] ? (WORD_NUM[every[1]] ?? parseFloat(every[1])) : 1;
    const unit = every[2].startsWith("s") ? 1 : every[2].startsWith("m") ? 60 : every[2].startsWith("h") ? 3600 : every[2].startsWith("d") ? 86400 : 0.05;
    return { type: "timer", seconds: Math.max(1, Math.round(n * unit)) };
  }

  if (/\bkills?\b|\bslays?\b|\bkilled\b/.test(low) && !/\b(is|gets|was) killed\b/.test(low)) {
    const after = low.slice(low.search(/\bkills?\b|\bslays?\b|\bkilled\b/));
    const e = findEntity(after.replace(/^\w+/, "")) || "#ANY";
    return { type: "kill", target: e };
  }
  if (/\b(dies|died|die|is killed|gets killed|death)\b/.test(low)) return { type: "death" };
  if (/(first (time )?(join|log)|joins? for the first time|new players?( join)?|first time (a )?player)/.test(low)) return { type: "join", first: true };
  if (/\b(joins?|logs? ?in|connects?|comes online)\b/.test(low)) return { type: "join" };
  if (/\b(leaves?|quits?|logs? ?(out|off)|disconnects?|goes offline)\b/.test(low)) return { type: "quit" };
  if (/\brespawns?\b/.test(low)) return { type: "respawn" };
  const brk = low.match(/\b(breaks?|breaking|mines?|mining|digs?|digging|destroys?)\b(.*)/);
  if (brk) return { type: "break", block: findBlock(brk[2]) || "#ANY" };
  const plc = low.match(/\bplaces?\b(.*)/);
  if (plc) return { type: "place", block: findBlock(plc[1]) || "#ANY" };
  const eat = low.match(/\b(eats?|drinks?|consumes?)\b(.*)/);
  if (eat) return { type: "consume", material: findMaterial(eat[2])?.id || "#ANY" };
  const click = low.match(/\b(right[- ]?clicks?|uses?|activates?|holds right[- ]?click (with|on))\b(.*)/);
  if (click) {
    const rest = click[3] || "";
    const onBlock = /^\s*(on |at )?(an? |the )?\w+ block|\bon (an? |the )/.test(rest);
    const m = findMaterial(rest);
    if (onBlock && m) return { type: "useblock", block: m.id };
    const e = findEntity(rest);
    if (/\bon (an? |another |the )?(player|villager|mob|animal|\w+)\b/.test(rest) && e && !m) return { type: "useentity", target: e };
    return { type: "use", material: m?.id || "#ANY" };
  }
  const hit = low.match(/\b(hits?|attacks?|punch(es)?|damages|shoots?)\b(.*)/);
  if (hit) return { type: "attack", target: findEntity(hit[3]) || "#ANY", projectile: /shoot/.test(hit[1]) };
  const dmg = low.match(/\b(takes?|receives?|gets?|suffers?)\s+(\w+\s+)?damage\b|\bgets? (hurt|hit)\b|\bis (hurt|hit)\b|\bfalls?\b/);
  if (dmg) {
    const c = low.match(/\b(fall|fire|lava|drowning|explosion|void|projectile|lightning|freeze)\b/);
    return { type: "damage", cause: c ? c[1].toUpperCase() : /\bfalls?\b/.test(low) ? "FALL" : null };
  }
  const chat = sentence.match(/\b(?:says?|types?|writes?|sends?|chats?)\s+["“']([^"”']{1,40})["”']/i);
  if (chat) return { type: "chat", word: chat[1].toLowerCase() };
  if (/\b(sneaks?|crouch(es)?|shifts?)\b/.test(low)) return { type: "sneak" };
  if (/\b(catches? (a )?fish|fishes|reels? in)\b/.test(low)) return { type: "fish" };
  if (/\b(sleeps?|goes? to (bed|sleep)|enters? a bed|lies? (down )?in a bed)\b/.test(low)) return { type: "sleep" };
  if (/\blevels? up\b/.test(low)) return { type: "levelup" };
  if (/\bjumps?\b/.test(low)) return { type: "jump" };
  return null;
}

// ---------- actions ----------

function quoted(text) {
  return [...String(text).matchAll(/["“]([^"”]{1,200})["”]/g)].map((m) => m[1]);
}

function scopeOf(window, trig, offensive) {
  const w = window.toLowerCase().replace(/["“][^"”]*["”]/g, "");
  if (/\b(everyone|everybody|all (online )?players|every player|the (whole )?server)\b/.test(w)) return "all";
  const hasTarget = ["kill", "attack", "useentity"].includes(trig.type) || (trig.type === "command" && trig.targetArg);
  if (!hasTarget) return "subject";
  if (/\b(the killer|the attacker|the shooter|the player who|yourself|themselves|the sender|you)\b/.test(w)) return "subject";
  if (/\b(the target|the victim|the mob|the enemy|that player|the other player|the entity|it|the \w+ they (hit|killed|attacked))\b/.test(w)) return "target";
  if (trig.type === "command") return "target";
  return offensive ? "target" : "subject";
}

function messageText(effectText, verbIndex) {
  const q = quoted(effectText.slice(Math.max(0, verbIndex - 5)));
  if (q.length) return q[0];
  const verb = effectText.slice(verbIndex).match(/^(\w+)/)?.[1]?.toLowerCase() || "";
  if (!/^(say|says|tell|tells|broadcast|broadcasts|announce|announces|warn|warns|notify|notifies)$/.test(verb)) return null;
  const rest = effectText.slice(verbIndex).replace(/^\w+\s+/, "")
    .replace(/^(them|the player|everyone|all players|the server|a message|a title|the message|saying|that|with)\s+/gi, "")
    .split(/[,.;!]|\s+and\s+(?=(?:${ACTION_VERBS})\b)|\s+then\s+/)[0].trim();
  if (rest.length < 2) return null;
  return rest.charAt(0).toUpperCase() + rest.slice(1) + (/[.!?]$/.test(rest) ? "" : "!");
}

function actions(effect, trig, sentence) {
  const text = effect;
  const low = text.toLowerCase();
  const out = [];
  const add = (a, window) => out.push({ ...a, scope: a.scope || scopeOf(window ?? text, trig, a.offensive) });
  const at = (re) => { const m = low.match(re); return m ? m.index : -1; };
  const windowAt = (i) => text.slice(Math.max(0, i - 10), i + 70);

  // messages
  let i = at(/\b(broadcast|announce|tell everyone|message everyone|send (a message )?to everyone|tell the (whole )?server)\b/);
  if (i >= 0) {
    const t = messageText(text, i) || "Something happened!";
    out.push({ type: "broadcast", text: t, scope: "all" });
  }
  i = at(/\b(title|big text|on (their|the) screen)\b/);
  if (i >= 0) { const t = quoted(text)[0] || messageText(text, i); if (t) add({ type: "title", text: t }, windowAt(i)); }
  i = at(/\baction ?bar\b/);
  if (i >= 0) { const t = quoted(text)[0] || messageText(text, i); if (t) add({ type: "actionbar", text: t }, windowAt(i)); }
  i = at(/\b(say|says|tell|tells|send|sends|message|messages|whisper|whispers|notify|notifies|warn|warns)\b(?! everyone| to everyone)/);
  if (i >= 0 && !out.some((a) => ["broadcast", "title", "actionbar"].includes(a.type))) {
    const t = messageText(text, i);
    if (t) add({ type: "message", text: t }, windowAt(i));
  }

  // effects (before items: "give them speed 2")
  for (const [key, re] of EFFECTS) {
    const m = low.match(re);
    if (!m) continue;
    if (key === "glowing" && /glowstone/.test(low)) continue;
    if (key === "slowness" && /slow fall/.test(low)) continue;
    if (key === "speed" && /attack speed|speed up time/.test(low)) continue;
    if (key === "poison" && /poisonous potato/.test(low)) continue;
    const after = low.slice(m.index + m[0].length, m.index + m[0].length + 14);
    const lv = after.match(/^\s*(?:level\s*)?(\d+|i{1,3}|iv|v|vi{0,3}|ix|x)\b/);
    const level = lv ? (ROMAN[lv[1]] ?? parseInt(lv[1], 10)) : 1;
    const secs = near(low.slice(m.index), /for|lasting|lasts/) ?? near(low, /for|lasting|lasts/) ?? (key.startsWith("instant") ? 1 : 10);
    add({ type: "effect", effect: key, level: Math.max(1, Math.min(10, level || 1)), seconds: Math.min(3600, secs), offensive: NEGATIVE_EFFECTS.has(key) }, windowAt(m.index));
  }
  if (/\b(clear|remove|cure)s?\s+(all\s+)?(their\s+|of\s+)?(potion\s+)?effects\b/.test(low)) add({ type: "cleareffects" });

  // items
  const giveRe = /\b(give|gives|giving|reward|rewards|grant|grants|drop|drops|award|awards|receive|receives|get|gets)\b/g;
  let gm;
  const seen = new Set();
  while ((gm = giveRe.exec(low))) {
    const rest = text.slice(gm.index + gm[0].length).split(/[,.;!]|\s+and\s+(?=(?:strike|launch|heal|feed|send|say|tell|broadcast|teleport|spawn|set|play|explode|kill|apply|clear|run|kick)\b)/i)[0];
    if (/^\s*(\w+\s+)?(speed|strength|regen|resistance|haste|jump|invisib|night vision|fire res|absorption|slowness|poison|weakness|blind|glow|levitat|luck|saturation|health boost|water breathing|slow fall|nausea|wither effect|darkness|damage|xp|exp|experience)/i.test(rest)) continue;
    const m = findMaterial(rest);
    if (!m || seen.has(m.id)) continue;
    seen.add(m.id);
    const count = Math.max(1, Math.min(2304, countBefore(rest, m.index)));
    const isDrop = /^drops?$/.test(gm[1]) && ["kill", "break"].includes(trig.type);
    add({ type: isDrop ? "dropitem" : "give", material: m.id, amount: count, scope: isDrop ? "here" : undefined }, windowAt(gm.index));
  }
  const xp = low.match(/(\d+)\s*(xp|exp|experience)(\s+levels?|\s+points?)?|(\d+)\s+levels?\b/);
  if (xp) add({ type: "xp", amount: parseInt(xp[1] || xp[4], 10), levels: !!(xp[3] && /level/.test(xp[3])) || !!xp[4] });

  // health & food
  const heal = low.match(/\b(fully heal|heal(s|ed)? (them |the player |you )?(fully|completely|to full)|full health|restores? (all |their )?health|heal(s)?\b)(?:[^,.;]*?(\d+(?:\.\d+)?)\s*hearts?)?/);
  if (heal && !/heal(ing)? (potion|effect)/.test(low)) {
    const hearts = heal[6] ? parseFloat(heal[6]) : null;
    add({ type: "heal", hearts: /full|fully|completely|all/.test(heal[0]) ? null : hearts }, windowAt(heal.index));
  }
  if (/\bfeeds?\b|fill(s)? (their |the player'?s )?(hunger|food)|restores? (their )?hunger/.test(low)) add({ type: "feed" });
  const dmg = low.match(/\b(damages?|deals?|hurts?|does|do|takes? away|removes?)\s+(\d+(?:\.\d+)?)\s*(hearts?|damage|hp|health)/);
  if (dmg) add({ type: "damage", hearts: /heart/.test(dmg[3]) ? parseFloat(dmg[2]) : parseFloat(dmg[2]) / 2, offensive: true }, windowAt(dmg.index));
  if (/\b(instantly )?kills? (them|the (player|target|victim|mob)|it)\b|\b(and|then) (they )?die\b/.test(low) && trig.type !== "kill") add({ type: "kill", offensive: true });

  // world effects
  i = at(/\b(lightning|smites?|thunder ?bolt|strikes? (them |it )?(down|with))\b/);
  if (i >= 0) add({ type: "lightning", harmless: /harmless|visual|fake|cosmetic|(doesn'?t|don'?t|without) (hurt|damage)/.test(low), offensive: true }, windowAt(i));
  i = at(/\b(explodes?|explosion|blows? up|blow (them )?up|boom|detonates?)\b/);
  if (i >= 0) {
    const power = parseFloat(low.match(/power (?:of )?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?) power/)?.slice(1).find(Boolean) || "3");
    add({ type: "explosion", power: Math.min(10, power), breakBlocks: /break(s|ing)? blocks|destroy(s)? (the )?(blocks|terrain)|grief/.test(low), offensive: true }, windowAt(i));
  }
  i = at(/\b(sets? (them |it |the \w+ )?on fire|ignites?|burns?|set ablaze)\b/);
  if (i >= 0 && !/fire resistance/.test(low)) add({ type: "fire", seconds: near(low.slice(i), /for/) ?? 5, offensive: true }, windowAt(i));
  i = at(/\b(launch(es)?|flings?|yeets?|throws? (them )?(up|into the air)|knocks? (them )?up|into the air|sky ?high|boosts? (them )?up)\b/);
  if (i >= 0) {
    const blocks = parseFloat(low.slice(i).match(/(\d+)\s*blocks?/)?.[1] || "0");
    add({ type: "launch", power: blocks ? Math.min(6, Math.sqrt(blocks) * 0.42) : 1.4, offensive: /them|target|enemy|victim|mob/.test(low.slice(i, i + 30)) }, windowAt(i));
  }
  i = at(/\b(dash(es)?|propels?|push(es)? (them |you )?forward|boosts? (them |you )?forward|leaps? forward)\b/);
  if (i >= 0) add({ type: "dash", power: 1.6 }, windowAt(i));
  i = at(/\b(knock(s)? (them |it )?back|knockback|push(es)? (them |it |enemies )?(away|back))\b/);
  if (i >= 0) add({ type: "knockback", power: 1.5, offensive: true }, windowAt(i));

  // teleports
  if (/teleports? (them |you |the player |everyone )?(back )?to (the )?spawn|sends? (them |you )?(back )?to spawn/.test(low)) add({ type: "tpspawn" });
  else if (/random(ly)? teleport|teleports? (them |you )?(to )?(a )?random|\brtp\b|wild teleport/.test(low)) add({ type: "tprandom", radius: parseInt(low.match(/(\d+)\s*blocks?/)?.[1] || "1000", 10) });
  else if (/teleports? (them |you )?(\d+) blocks? (up|into the sky|high)/.test(low)) add({ type: "tpup", blocks: parseInt(low.match(/(\d+) blocks?/)[1], 10) });
  else if (/teleports? (them |you )?(to )?(the )?(target|that player|the player)/.test(low) && trig.type === "command" && trig.targetArg) add({ type: "tptarget", scope: "subject" });

  // spawning
  const sp = low.match(/\b(spawn|spawns|summon|summons|release|releases)\s+(.{0,60})/);
  if (sp && !/spawn ?point|to spawn|at spawn|the spawn/.test(sp[0])) {
    const e = findEntity(sp[2]);
    if (e && !e.startsWith("#")) {
      const ws = words(sp[2]);
      const nm = ws.slice(0, 3).join(" ").match(/^(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\b/);
      add({ type: "spawnmob", entity: e, amount: Math.min(50, nm ? (WORD_NUM[nm[1]] ?? parseInt(nm[1], 10)) : 1), scope: "here" });
    }
  }

  // sounds & particles
  i = at(/\b(plays?|sound|ding|chime)\b/);
  if (i >= 0 && /sound|ding|chime|plays? a/.test(low)) {
    const s = SOUNDS.find(([, re]) => re.test(low));
    add({ type: "sound", sound: s ? s[0] : "entity.player.levelup", scope: /everyone|all players/.test(low) ? "all" : "here" });
  }
  if (/\bparticles?\b|sparkles?|\bhearts appear|\beffects? around\b/.test(low)) {
    const p = PARTICLES.find(([, re]) => re.test(low));
    add({ type: "particles", particle: p ? p[0] : "HAPPY_VILLAGER", scope: "here" });
  }

  // player state
  if (/\b(lets?|allows?|gives?|grant(s)?) (them |the player |you )?(to )?fly\b|enables? (their )?fl(y|ight)|toggles? (their )?fl(y|ight)|can fly\b/.test(low)) add({ type: "fly", toggle: /toggle/.test(low) });
  const gm2 = low.match(/\b(creative|survival|adventure|spectator)( mode)?\b/);
  if (gm2 && /\b(gamemode|game mode|put|puts|set|sets|switch|switches|mode)\b/.test(low)) add({ type: "gamemode", mode: gm2[1].toUpperCase() });
  if (/\bkicks? (them|the player|everyone)\b/.test(low)) add({ type: "kick", text: quoted(text)[0] || "You were kicked." });
  const tod = low.match(/\b(?:makes? it|set(?:s)? (?:the )?time to|turns? it(?: to)?|sets? it to|changes? (?:the )?time to)\s*(day|daytime|night|nighttime|noon|midnight|morning)\b/);
  if (tod) add({ type: "time", time: { day: 1000, daytime: 1000, morning: 0, noon: 6000, night: 13000, nighttime: 13000, midnight: 18000 }[tod[1]], scope: "here" });
  const wx = low.match(/\b(clear (the )?weather|make it (rain|storm|thunder)|start (a )?(storm|rain)|stops? (the )?rain)\b/);
  if (wx) add({ type: "weather", storm: /rain|storm|thunder/.test(wx[0]) && !/stop|clear/.test(wx[0]), scope: "here" });

  // drops
  const mult = low.match(/\b(double|triple|2x|3x|4x|twice|extra)\s+(the\s+)?(drops?|loot|items)\b|\bdrops? (double|triple|twice)\b/);
  if (mult && ["break", "kill"].includes(trig.type)) {
    const w = mult[0];
    add({ type: "extradrops", multiplier: /triple|3x/.test(w) ? 3 : /4x/.test(w) ? 4 : 2, scope: "here" });
  }

  // console command
  const cc = text.match(/\b(?:runs?|executes?|performs?)\s+(?:the\s+)?(?:console\s+)?(?:command\s+)?["“]?\/?([a-z][^"”]*?)["”]?(?:\s+as (?:the )?console)?(?:[.,;]|$)/i);
  if (cc && /command|console|["“]\//i.test(cc[0])) add({ type: "console", command: cc[1].trim() });

  // cancel
  if (/\b(cancel(s|led)?|prevents? (it|that|this)|stops? (it|that|this)|denies?|blocks? (it|that|this))\b/.test(low)) out.push({ type: "cancel", scope: "here" });

  return out;
}

// ---------- conditions ----------

function conditions(sentence, trig) {
  const low = sentence.toLowerCase();
  const c = {};
  const pct = percent(low) ?? (() => { const m = low.match(/\b(\d+) in (\d+) chance|1\s*\/\s*(\d+) chance/); return m ? (m[3] ? 100 / m[3] : (parseInt(m[1], 10) / parseInt(m[2], 10)) * 100) : null; })();
  if (pct != null && pct < 100) c.chance = Math.max(0.01, Math.round(pct * 100) / 100);
  const cd = near(low, /cooldown|cool down|cd/);
  if (cd) c.cooldown = cd;
  if (/\b(admins?|ops?|operators?|staff|owners?)( only)?\b|only (for )?(admins?|ops?|staff)/.test(low) && !/\b(tell|message|notify|alert)s? (the )?(admins?|staff|ops)\b/.test(low)) c.op = true;
  const perm = sentence.match(/permission\s+[`'"]?([a-z0-9_.-]+\.[a-z0-9_.-]+)/i);
  if (perm) c.permission = perm[1].toLowerCase();
  const hold = low.match(/\b(while|when|if)\s+(they'?re\s+|they are\s+|the player is\s+)?holding\s+(.{1,40})|\bwith (an? |the )?(.{1,30}) in (their|your|the) (main ?)?hand/);
  if (hold && trig.type !== "use") {
    const m = findMaterial(hold[3] || hold[5] || "");
    if (m) c.holding = m.id;
  }
  if (!c.holding && ["attack", "kill", "break"].includes(trig.type)) {
    const w = low.match(/\b(?:hits?|attacks?|kills?|breaks?|mines?|punch(?:es)?)\b[^,.]*?\bwith (?:an? |the |their |a )?([a-z ]{2,30}?)(?=[,.;]|$|\s+(?:and|they|then|it|gives?|will)\b)/);
    const m = w && findMaterial(w[1]);
    if (m) c.holding = m.id;
  }
  if (/\bwhile (sneaking|crouching|shifting)\b|\bwhen (they'?re |they are )?(sneaking|crouching)\b/.test(low) && trig.type !== "sneak") c.sneaking = true;
  const hp = low.match(/\b(below|under|less than|lower than)\s+(\d+(?:\.\d+)?)\s*hearts?/);
  if (hp) c.healthBelow = parseFloat(hp[2]);
  const wd = low.match(/\bin the (nether|end|overworld)\b/);
  if (wd) c.world = wd[1];
  if (/\b(at|during the) night\b|\bat nighttime\b/.test(low)) c.time = "night";
  else if (/\b(during the|in the) day(time)?\b/.test(low)) c.time = "day";
  if (/\bin (the )?(rain|a storm)\b|\bwhile it'?s raining\b/.test(low)) c.raining = true;
  if (/\bonce\b(?! every)|\bonly once\b|one time only/.test(low) && trig.type !== "join") c.once = true;
  return c;
}

// ---------- public API ----------

/** Parses one sentence. Returns a rule, a partial rule (trigger but no action) or null. */
export function parseRule(sentence) {
  const clean = sentence.trim().replace(/\s+/g, " ");
  const low = clean.toLowerCase();
  const restricted = restriction(low, clean);
  if (restricted) {
    const msg = quoted(clean)[0];
    const acts = [{ type: "cancel", scope: "here" }];
    if (msg) acts.push({ type: "message", text: msg, scope: "subject" });
    else if (["break", "place", "drop", "craft", "use", "consume"].includes(restricted.type)) acts.push({ type: "message", text: "&cYou can't do that here.", scope: "subject" });
    return { trigger: restricted, conditions: conditions(clean, restricted), actions: acts, sentence: clean, restriction: true };
  }
  const { cause, effect } = splitTrigger(clean);
  let trig = trigger(cause, clean) || (cause !== clean ? trigger(clean, clean) : null);
  if (!trig) return null;
  const acts = actions(trig.type === "command" || cause === effect ? clean : effect, trig, clean);
  const cond = conditions(clean, trig);
  if (trig.type === "command" && !acts.length) return { trigger: trig, conditions: cond, actions: [], sentence: clean, partial: true };
  return { trigger: trig, conditions: cond, actions: acts, sentence: clean, partial: acts.length === 0 };
}

/**
 * A follow-up sentence with no trigger of its own ("Admins only.", "It also gives them 5 diamonds.",
 * "30 second cooldown.") extends the rule before it. Returns true if it added anything.
 */
export function extendRule(rule, sentence) {
  const clean = sentence.trim().replace(/\s+/g, " ");
  const extra = conditions(clean, rule.trigger);
  const acts = actions(clean, rule.trigger, clean).filter((a) => !(a.type === "message" && rule.actions.some((x) => x.type === "message" && x.text === a.text)));
  let changed = false;
  for (const [k, v] of Object.entries(extra)) {
    if (rule.conditions[k] !== v) { rule.conditions[k] = v; changed = true; }
  }
  if (acts.length) { rule.actions.push(...acts); changed = true; }
  if (changed) rule.sentence = `${rule.sentence} ${clean}`;
  return changed;
}

// ---------- descriptions for the plan ----------

const TRIGGER_TEXT = {
  command: (t) => `/${t.name}${t.targetArg ? " <player>" : ""}${t.amountArg ? " <amount>" : ""}`,
  timer: (t) => `Every ${t.seconds >= 60 && t.seconds % 60 === 0 ? `${t.seconds / 60} min` : `${t.seconds}s`}`,
  join: (t) => (t.first ? "When a new player joins" : "When a player joins"),
  quit: () => "When a player leaves",
  death: () => "When a player dies",
  kill: (t) => `When a player kills ${nice(t.target)}`,
  respawn: () => "When a player respawns",
  break: (t) => `When a player breaks ${nice(t.block)}`,
  place: (t) => `When a player places ${nice(t.block)}`,
  consume: (t) => `When a player eats ${t.material === "#ANY" ? "anything" : nice(t.material)}`,
  use: (t) => `When a player right-clicks ${t.material === "#ANY" ? "with any item" : `a ${nice(t.material)}`}`,
  useblock: (t) => `When a player right-clicks ${nice(t.block)}`,
  useentity: (t) => `When a player right-clicks ${nice(t.target)}`,
  attack: (t) => `When a player ${t.projectile ? "shoots" : "hits"} ${nice(t.target)}`,
  damage: (t) => `When a player takes ${t.cause ? t.cause.toLowerCase() + " " : ""}damage`,
  chat: (t) => `When a player says "${t.word}"`,
  sneak: () => "When a player sneaks",
  fish: () => "When a player catches a fish",
  sleep: () => "When a player goes to bed",
  levelup: () => "When a player levels up",
  jump: () => "When a player jumps",
  hunger: () => "Hunger",
  keepinv: () => "Keep inventory",
  explode: () => "Explosions breaking blocks",
  spawn: (t) => `${nice(t.entity)} spawning`,
  drop: () => "Dropping items",
  craft: (t) => `Crafting ${nice(t.material)}`,
};

const ACTION_TEXT = {
  message: (a) => `tell ${a.scope === "target" ? "the target" : "them"} "${a.text}"`,
  broadcast: (a) => `broadcast "${a.text}"`,
  title: (a) => `show the title "${a.text}"`,
  actionbar: (a) => `show "${a.text}" on the action bar`,
  give: (a) => `give ${a.amount} ${nice(a.material)}`,
  dropitem: (a) => `drop ${a.amount} ${nice(a.material)}`,
  xp: (a) => `give ${a.amount} ${a.levels ? "XP levels" : "XP"}`,
  heal: (a) => (a.hearts ? `heal ${a.hearts} hearts` : "fully heal"),
  feed: () => "fill hunger",
  damage: (a) => `deal ${a.hearts} hearts of damage`,
  kill: () => "kill",
  effect: (a) => `${nice(a.effect)} ${a.level} for ${a.seconds}s`,
  cleareffects: () => "clear effects",
  lightning: (a) => (a.harmless ? "harmless lightning" : "strike lightning"),
  explosion: (a) => `explosion (power ${a.power}${a.breakBlocks ? ", breaks blocks" : ", no block damage"})`,
  fire: (a) => `set on fire for ${a.seconds}s`,
  launch: () => "launch into the air",
  dash: () => "dash forward",
  knockback: () => "knock back",
  tpspawn: () => "teleport to spawn",
  tprandom: (a) => `random teleport within ${a.radius} blocks`,
  tpup: (a) => `teleport ${a.blocks} blocks up`,
  tptarget: () => "teleport to the target",
  spawnmob: (a) => `spawn ${a.amount} ${nice(a.entity)}`,
  sound: () => "play a sound",
  particles: (a) => `${nice(a.particle)} particles`,
  fly: (a) => (a.toggle ? "toggle flight" : "allow flight"),
  gamemode: (a) => `${a.mode.toLowerCase()} mode`,
  kick: () => "kick",
  time: (a) => `set time to ${a.time}`,
  weather: (a) => (a.storm ? "start a storm" : "clear the weather"),
  extradrops: (a) => `${a.multiplier}x drops`,
  console: (a) => `run /${a.command}`,
  cancel: () => "block it",
};

export function describeRule(r) {
  const t = TRIGGER_TEXT[r.trigger.type]?.(r.trigger) || r.trigger.type;
  const scopeWord = (a) => (a.scope === "target" ? " (target)" : a.scope === "all" && a.type !== "broadcast" ? " (everyone)" : "");
  const acts = r.actions.map((a) => (ACTION_TEXT[a.type]?.(a) || a.type) + scopeWord(a)).join(", ");
  const c = r.conditions;
  const conds = [c.chance && `${c.chance}% chance`, c.cooldown && `${c.cooldown}s cooldown`, c.op && "admins only", c.permission && `needs ${c.permission}`,
    c.holding && `holding ${nice(c.holding)}`, c.sneaking && "while sneaking", c.healthBelow && `below ${c.healthBelow} hearts`,
    c.world && `in the ${c.world}`, c.time && `at ${c.time}`, c.raining && "while raining", c.once && "once per player"].filter(Boolean);
  if (r.restriction) {
    const what = r.trigger.type === "keepinv" ? "Players keep their items and XP when they die" : r.trigger.type === "hunger" ? "Hunger is disabled" : `${t}: blocked`;
    const also = r.trigger.also ? `; ${TRIGGER_TEXT[r.trigger.also.type](r.trigger.also)}: blocked` : "";
    return `${what}${also}${conds.length ? ` (${conds.join(", ")})` : ""}`;
  }
  return `${t} → ${acts || "nothing"}${conds.length ? ` (${conds.join(", ")})` : ""}`;
}
