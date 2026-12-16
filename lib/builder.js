// Compiles Maven projects (Paper, Spigot, Velocity) to check the code and produce a jar.
// Only the server-owned pom.xml and files under src/ are written, so generated code
// can't add Maven extensions or build plugins.

import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const M2 = process.env.MAVEN_REPO || path.join(os.tmpdir(), "pm-m2");
const BUILD_TIMEOUT_MS = Number(process.env.BUILD_TIMEOUT_MS || 5 * 60 * 1000);

export function hasMaven() {
  return new Promise((resolve) => {
    const p = spawn("mvn", ["-v"], { stdio: "ignore" });
    p.on("error", () => resolve(false));
    p.on("close", (code) => resolve(code === 0));
  });
}

function run(cmd, args, { cwd, signal }) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env: process.env });
    let output = "";
    const collect = (d) => {
      if (output.length < 400_000) output += d.toString();
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    const kill = () => child.kill("SIGKILL");
    const timer = setTimeout(kill, BUILD_TIMEOUT_MS);
    signal?.addEventListener("abort", kill, { once: true });
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: -1, output: output + "\n" + e.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

function summarize(output) {
  const errors = output
    .split("\n")
    .filter((l) => l.startsWith("[ERROR]") && !/Re-run Maven|-> \[Help|For more information|^\[ERROR\]\s*$|To see the full stack/.test(l));
  return (errors.length ? errors.slice(0, 80).join("\n") : output.slice(-6000)).trim();
}

export async function mavenBuild(files, { signal } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "pm-build-"));
  try {
    for (const f of files) {
      if (f.path !== "pom.xml" && !f.path.startsWith("src/")) continue;
      const full = path.join(dir, f.path);
      if (!full.startsWith(dir + path.sep)) continue;
      await fs.mkdir(path.dirname(full), { recursive: true });
      await fs.writeFile(full, f.content);
    }
    const { code, output } = await run(
      "mvn",
      ["-B", "-ntp", "-e", `-Dmaven.repo.local=${M2}`, "-DskipTests", "package"],
      { cwd: dir, signal }
    );
    if (code === 0) {
      const target = path.join(dir, "target");
      const jars = (await fs.readdir(target)).filter(
        (n) => n.endsWith(".jar") && !n.startsWith("original-") && !n.endsWith("-sources.jar")
      );
      if (jars.length) {
        const jar = await fs.readFile(path.join(target, jars[0]));
        return { ok: true, jarName: jars[0], jar: jar.toString("base64"), log: "BUILD SUCCESS" };
      }
    }
    return { ok: false, log: summarize(output) };
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
