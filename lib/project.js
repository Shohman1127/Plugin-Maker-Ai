// Project identity, server-owned build files, version lookups, output parsing and static checks.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WRAPPER_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "engine", "data", "gradle-wrapper");
const GRADLE_VERSION = "9.9.4";
let wrapperCache = null;
function gradleWrapper() {
  if (!wrapperCache) {
    wrapperCache = [
      { path: "gradlew", content: fs.readFileSync(path.join(WRAPPER_DIR, "gradlew"), "utf8"), executable: true },
      { path: "gradlew.bat", content: fs.readFileSync(path.join(WRAPPER_DIR, "gradlew.bat"), "utf8") },
      { path: "gradle/wrapper/gradle-wrapper.jar", content: fs.readFileSync(path.join(WRAPPER_DIR, "gradle-wrapper.jar")).toString("base64"), encoding: "base64" },
      {
        path: "gradle/wrapper/gradle-wrapper.properties",
        content: `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-${GRADLE_VERSION}-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`,
      },
    ];
  }
  return wrapperCache.map((f) => ({ ...f }));
}

export const PLATFORMS = {
  paper: { label: "Paper plugin", build: "maven" },
  spigot: { label: "Spigot plugin", build: "maven" },
  fabric: { label: "Fabric mod", build: "gradle" },
  velocity: { label: "Velocity proxy plugin", build: "maven" },
};

const JAVA_RESERVED = new Set(
  "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record yield".split(" ")
);

export function versionParts(v) {
  return String(v).split(".").map((n) => parseInt(n, 10) || 0);
}

export function compareVersions(a, b) {
  const x = versionParts(a);
  const y = versionParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

export function javaFor(platform, mc) {
  if (platform === "velocity") return 21;
  const [major] = versionParts(mc);
  if (major >= 26) return 25; // Minecraft 26.x requires Java 25
  if (compareVersions(mc, "1.20.5") >= 0) return 21;
  if (compareVersions(mc, "1.18") >= 0) return 17;
  if (compareVersions(mc, "1.17") >= 0) return 16;
  return 8;
}

function slugWord(s) {
  let w = String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (/^\d/.test(w)) w = "a" + w;
  if (JAVA_RESERVED.has(w)) w += "x";
  return w;
}

export function makeIdentity({ name, author, version, description }) {
  const words = String(name || "").replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/).filter(Boolean);
  let className = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("") || "GeneratedPlugin";
  if (/^\d/.test(className)) className = "P" + className;
  className = className.slice(0, 40);
  const id = slugWord(className) || "generatedplugin";
  const authorSlug = slugWord(author) || "example";
  const group = `com.${authorSlug}`;
  const pkg = `${group}.${id}`;
  const cleanVersion = /^[0-9A-Za-z.\-+]{1,20}$/.test(String(version || "")) ? String(version) : "1.0.0";
  return {
    displayName: String(name || "").trim().slice(0, 40) || className,
    className,
    id,
    group,
    pkg,
    author: String(author || "").trim().slice(0, 40) || "Unknown",
    version: cleanVersion,
    description: String(description || "").trim().slice(0, 200),
    mainPath: `src/main/java/${pkg.replace(/\./g, "/")}/${className}.java`,
  };
}

// ---------- live version lookups (Fabric) ----------

const fabricCache = new Map();

async function getText(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "plugin-maker-ai" },
  });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.text();
}

function mavenVersions(xml) {
  return [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1]);
}

export async function fabricVersions(mc) {
  const hit = fabricCache.get(mc);
  if (hit && Date.now() - hit.at < 6 * 3600 * 1000) return hit.value;

  // Loom 1.17+ needs Java 25, so Minecraft 1.21.x projects use the newest 1.16 release (Java 21).
  const modern = versionParts(mc)[0] >= 26;
  const v = { loader: "0.17.2", loom: modern ? "1.20.2" : "1.16.3", fabricApi: null, yarn: null, source: "fallback" };
  const results = await Promise.allSettled([
    getText("https://meta.fabricmc.net/v2/versions/loader").then((t) => {
      const list = JSON.parse(t);
      const stable = list.find((x) => x.stable) || list[0];
      if (stable) v.loader = stable.version;
    }),
    getText(`https://meta.fabricmc.net/v2/versions/yarn/${encodeURIComponent(mc)}`).then((t) => {
      const list = JSON.parse(t);
      if (list[0]) v.yarn = list[0].version;
    }),
    getText("https://maven.fabricmc.net/net/fabricmc/fabric-api/fabric-api/maven-metadata.xml").then((t) => {
      const list = mavenVersions(t).filter((x) => x.endsWith(`+${mc}`));
      if (list.length) v.fabricApi = list[list.length - 1];
    }),
    getText("https://maven.fabricmc.net/fabric-loom/fabric-loom.gradle.plugin/maven-metadata.xml").then((t) => {
      const list = mavenVersions(t).filter((x) => /^\d+\.\d+(\.\d+)?$/.test(x) && (modern || compareVersions(x, "1.17") < 0));
      if (list.length) v.loom = list.sort(compareVersions).at(-1);
    }),
  ]);
  v.source = results.every((r) => r.status === "fulfilled") ? "live" : "partial";
  fabricCache.set(mc, { at: Date.now(), value: v });
  return v;
}

// ---------- server-owned build files ----------

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function mavenPom(ctx, repos, dep) {
  const { ident, java } = ctx;
  return `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <groupId>${ident.group}</groupId>
    <artifactId>${ident.id}</artifactId>
    <version>${xml(ident.version)}</version>
    <packaging>jar</packaging>
    <name>${xml(ident.displayName)}</name>
    <description>${xml(ident.description)}</description>

    <properties>
        <java.version>${java}</java.version>
        <maven.compiler.release>${java}</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>

    <repositories>
${repos.map((r) => `        <repository>\n            <id>${r.id}</id>\n            <url>${r.url}</url>\n        </repository>`).join("\n")}
    </repositories>

    <dependencies>
        <dependency>
            <groupId>${dep.group}</groupId>
            <artifactId>${dep.artifact}</artifactId>
            <version>${dep.version}</version>
            <scope>provided</scope>
        </dependency>
    </dependencies>

    <build>
        <finalName>${ident.className}-\${project.version}</finalName>
        <resources>
            <resource>
                <directory>src/main/resources</directory>
                <filtering>true</filtering>
            </resource>
        </resources>
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-compiler-plugin</artifactId>
                <version>3.13.0</version>
                <configuration>
                    <release>${java}</release>
                </configuration>
            </plugin>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-resources-plugin</artifactId>
                <version>3.3.1</version>
            </plugin>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-jar-plugin</artifactId>
                <version>3.4.2</version>
            </plugin>
        </plugins>
    </build>
</project>
`;
}

export function makeBuildFiles(ctx) {
  const { platform, mc, ident, java, fabric } = ctx;
  if (platform === "paper") {
    return [{
      path: "pom.xml",
      content: mavenPom(ctx,
        [{ id: "papermc", url: "https://repo.papermc.io/repository/maven-public/" }],
        { group: "io.papermc.paper", artifact: "paper-api", version: `${mc}-R0.1-SNAPSHOT` }),
    }];
  }
  if (platform === "spigot") {
    return [{
      path: "pom.xml",
      content: mavenPom(ctx,
        [{ id: "spigotmc-repo", url: "https://hub.spigotmc.org/nexus/content/repositories/snapshots/" }],
        { group: "org.spigotmc", artifact: "spigot-api", version: `${mc}-R0.1-SNAPSHOT` }),
    }];
  }
  if (platform === "velocity") {
    return [{
      path: "pom.xml",
      content: mavenPom(ctx,
        [{ id: "papermc", url: "https://repo.papermc.io/repository/maven-public/" }],
        { group: "com.velocitypowered", artifact: "velocity-api", version: "3.4.0-SNAPSHOT" }),
    }];
  }
  // fabric
  const mappings = fabric.yarn
    ? `    mappings "net.fabricmc:yarn:\${project.yarn_mappings}:v2"`
    : `    mappings loom.officialMojangMappings()`;
  return [
    ...gradleWrapper(),
    {
      path: "settings.gradle",
      content: `pluginManagement {
    repositories {
        maven {
            name = 'Fabric'
            url = 'https://maven.fabricmc.net/'
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

rootProject.name = '${ident.id}'
`,
    },
    {
      path: "gradle.properties",
      content: `org.gradle.jvmargs=-Xmx1G
org.gradle.parallel=true

# Versions looked up from fabricmc.net (${fabric.source})
minecraft_version=${mc}
${fabric.yarn ? `yarn_mappings=${fabric.yarn}\n` : ""}loader_version=${fabric.loader}
fabric_version=${fabric.fabricApi || "SEE_fabricmc.net/develop"}

mod_version=${ident.version}
maven_group=${ident.group}
archives_base_name=${ident.id}
`,
    },
    {
      path: "build.gradle",
      content: `plugins {
    id 'fabric-loom' version '${fabric.loom}'
}

version = project.mod_version
group = project.maven_group

base {
    archivesName = project.archives_base_name
}

repositories {
    mavenCentral()
}

dependencies {
    minecraft "com.mojang:minecraft:\${project.minecraft_version}"
${mappings}
    modImplementation "net.fabricmc:fabric-loader:\${project.loader_version}"
    modImplementation "net.fabricmc.fabric-api:fabric-api:\${project.fabric_version}"
}

processResources {
    inputs.property "version", project.version
    filesMatching("fabric.mod.json") {
        expand "version": project.version
    }
}

tasks.withType(JavaCompile).configureEach {
    it.options.release = ${java}
}

java {
    sourceCompatibility = JavaVersion.VERSION_${java}
    targetCompatibility = JavaVersion.VERSION_${java}
}
`,
    },
  ];
}

export async function buildContext({ platform, mc, ident, options }) {
  const java = javaFor(platform, mc);
  const fabric = platform === "fabric" ? await fabricVersions(mc) : null;
  const ctx = { platform, label: PLATFORMS[platform].label, mc, java, ident, fabric, options: options || {} };
  ctx.buildFiles = makeBuildFiles(ctx);
  ctx.locked = new Set(ctx.buildFiles.map((f) => f.path));
  ctx.apiDesc = {
    paper: `paper-api ${mc}-R0.1-SNAPSHOT`,
    spigot: `spigot-api ${mc}-R0.1-SNAPSHOT`,
    velocity: "velocity-api 3.4.0-SNAPSHOT",
    fabric: fabric ? `Minecraft ${mc}, Fabric Loader ${fabric.loader}, Fabric API ${fabric.fabricApi || "latest"}` : "",
  }[platform];
  ctx.versions = { java, api: ctx.apiDesc, ...(fabric ? { mappings: fabric.yarn ? `Yarn ${fabric.yarn}` : "Mojang", loom: fabric.loom, lookup: fabric.source } : {}) };
  return ctx;
}

// ---------- output parsing ----------

export function safePath(p) {
  const s = String(p || "").trim().replace(/\\/g, "/").replace(/^\.\//, "");
  if (!s || s.length > 240) return null;
  if (s.startsWith("/") || /^[A-Za-z]:/.test(s)) return null;
  if (s.split("/").some((part) => part === ".." || part === "" || part === ".")) return null;
  if (/[\0<>:"|?*]/.test(s)) return null;
  return s;
}

function stripFences(c) {
  const m = c.match(/^\s*```[\w.+-]*\r?\n([\s\S]*?)\r?\n```\s*$/);
  return m ? m[1] : c;
}

export function parseOutput(text) {
  const files = [];
  const index = new Map();
  const re = /^=== FILE: (.+?) ===[ \t]*\r?\n([\s\S]*?)\r?\n=== END FILE ===[ \t]*$/gm;
  let m;
  while ((m = re.exec(text))) {
    const p = safePath(m[1]);
    if (!p) continue;
    let content = stripFences(m[2]);
    if (!content.endsWith("\n")) content += "\n";
    if (index.has(p)) files[index.get(p)].content = content;
    else {
      index.set(p, files.length);
      files.push({ path: p, content });
    }
  }
  const deletes = [...text.matchAll(/^=== DELETE: (.+?) ===[ \t]*$/gm)].map((x) => safePath(x[1])).filter(Boolean);
  const notesMatch = text.match(/=== NOTES ===[ \t]*\r?\n([\s\S]*?)(?:\r?\n=== END NOTES ===|$)/);
  return {
    files,
    deletes,
    notes: notesMatch ? notesMatch[1].trim() : "",
    noChanges: files.length === 0 && deletes.length === 0 && /\bNO_CHANGES\b/.test(text),
  };
}

export function serializeFiles(files) {
  return files.filter((f) => f.encoding !== "base64").map((f) => `=== FILE: ${f.path} ===\n${f.content.replace(/\n$/, "")}\n=== END FILE ===`).join("\n\n");
}

// Applies changes onto base. Locked (server-owned) paths can't be changed or deleted.
export function mergeFiles(base, changes = [], deletes = [], locked = new Set()) {
  const map = new Map(base.map((f) => [f.path, { ...f }]));
  for (const d of deletes) if (!locked.has(d)) map.delete(d);
  for (const f of changes) if (!locked.has(f.path)) map.set(f.path, { ...f });
  return [...map.values()].sort((a, b) => a.path.localeCompare(b.path));
}

// ---------- static checks fed back to the AI ----------

export function staticChecks(ctx, files) {
  const problems = [];
  const byPath = new Map(files.map((f) => [f.path, f.content]));
  const javaFiles = files.filter((f) => f.path.endsWith(".java"));
  const { ident, platform } = ctx;

  if (!javaFiles.length) problems.push("The project has no Java source files.");
  if (!byPath.has(ident.mainPath)) problems.push(`The main class file ${ident.mainPath} is missing.`);

  for (const f of javaFiles) {
    if (!f.path.startsWith("src/main/java/")) {
      problems.push(`${f.path} is outside src/main/java/.`);
      continue;
    }
    const expected = f.path.slice("src/main/java/".length).split("/").slice(0, -1).join(".");
    const decl = f.content.match(/^\s*package\s+([\w.]+)\s*;/m);
    if (!decl) problems.push(`${f.path} has no package declaration (expected ${expected}).`);
    else if (decl[1] !== expected) problems.push(`${f.path} declares package ${decl[1]} but its folder means ${expected}.`);
    const cls = f.path.split("/").pop().replace(/\.java$/, "");
    if (!new RegExp(`\\b(class|interface|enum|record)\\s+${cls}\\b`).test(f.content)) {
      problems.push(`${f.path} does not declare a type named ${cls}.`);
    }
    if (/\bTODO\b|\/\/\s*\.\.\.|implement (this|me)|your code here/i.test(f.content)) {
      problems.push(`${f.path} contains a TODO or placeholder.`);
    }
  }

  if (platform === "paper" || platform === "spigot") {
    const yml = byPath.get("src/main/resources/plugin.yml");
    if (!yml) problems.push("src/main/resources/plugin.yml is missing.");
    else {
      const main = yml.match(/^main:\s*['"]?([\w.]+)/m);
      if (!main) problems.push("plugin.yml has no main: entry.");
      else if (main[1] !== `${ident.pkg}.${ident.className}`) {
        problems.push(`plugin.yml main is ${main[1]} but must be ${ident.pkg}.${ident.className}.`);
      }
      const block = yml.match(/^commands:[ \t]*\r?\n((?:[ \t]+.*(?:\r?\n|$)|\s*(?:\r?\n|$))*)/m);
      const declared = new Set(block ? [...block[1].matchAll(/^ {2}([\w-]+):/gm)].map((x) => x[1].toLowerCase()) : []);
      const used = new Set();
      for (const f of javaFiles) for (const c of f.content.matchAll(/getCommand\(\s*"([^"]+)"\s*\)/g)) used.add(c[1].toLowerCase());
      for (const c of used) if (!declared.has(c)) problems.push(`Command "${c}" is used with getCommand() but not declared under commands: in plugin.yml.`);
    }
  }

  if (platform === "fabric") {
    const raw = byPath.get("src/main/resources/fabric.mod.json");
    if (!raw) problems.push("src/main/resources/fabric.mod.json is missing.");
    else {
      try {
        const fmj = JSON.parse(raw);
        if (fmj.id !== ident.id) problems.push(`fabric.mod.json id is "${fmj.id}" but must be "${ident.id}".`);
        for (const [kind, list] of Object.entries(fmj.entrypoints || {})) {
          for (const e of [].concat(list)) {
            const cls = typeof e === "string" ? e : e?.value;
            if (!cls) continue;
            const p = `src/main/java/${cls.split("::")[0].replace(/\./g, "/")}.java`;
            if (!byPath.has(p)) problems.push(`fabric.mod.json "${kind}" entrypoint ${cls} has no source file (${p}).`);
          }
        }
        for (const mx of [].concat(fmj.mixins || [])) {
          const name = typeof mx === "string" ? mx : mx?.config;
          if (name && !byPath.has(`src/main/resources/${name}`)) problems.push(`Mixin config ${name} is listed but missing.`);
        }
      } catch {
        problems.push("fabric.mod.json is not valid JSON.");
      }
    }
  }

  if (platform === "velocity" && !javaFiles.some((f) => /@Plugin\s*\(/.test(f.content))) {
    problems.push("No class is annotated with @Plugin.");
  }

  return problems;
}
