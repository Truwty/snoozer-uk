import { spawn } from "node:child_process";

const children = new Set();
const configuredPort = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 3000;
const webPort = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 3000;
let shuttingDown = false;

function stop(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  }
  const forceTimer = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
  }, 10_000);
  forceTimer.unref();
  Promise.all([...children].map(child => new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    child.once("exit", resolve);
  }))).finally(() => process.exit(code));
}

function launchWebServer() {
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", String(webPort)], {
    stdio: "inherit",
    env: process.env,
  });
  children.add(child);
  child.on("error", error => {
    console.error("[startup] Next.js failed to start:", error);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    children.delete(child);
    if (!shuttingDown) {
      console.error(`[startup] Next.js exited unexpectedly (code=${code}, signal=${signal}).`);
      stop(code && code !== 0 ? code : 1);
    }
  });
}

function launchWorker(name, entry) {
  console.info("[startup] Starting " + name + " worker after web readiness.");
  const child = spawn(process.execPath, [entry], { stdio: "inherit", env: process.env });
  children.add(child);
  child.on("error", error => {
    console.error("[startup] " + name + " worker failed to start:", error);
    children.delete(child);
  });
  child.on("exit", (code, signal) => {
    children.delete(child);
    if (!shuttingDown) {
      console.error("[startup] " + name + " worker exited (code=" + code + ", signal=" + signal + "); the website and other workers will remain available.");
    }
  });
}

function launchDiscordWorker() {
  launchWorker("Discord", "workers/discord-presence/worker.mjs");
}

function launchYapperWorker() {
  launchWorker("Yapper", "workers/yapper-bot/worker.mjs");
}

async function waitForWebReady() {
  const healthUrl = `http://127.0.0.1:${webPort}/health/live`;
  const deadline = Date.now() + 90_000;
  while (!shuttingDown && Date.now() < deadline) {
    try {
      const response = await fetch(healthUrl, { signal: AbortSignal.timeout(3_000), cache: "no-store" });
      if (response.ok) {
        console.info("[startup] Web service health check passed.");
        return true;
      }
    } catch {
      // The web server is still starting; retry below.
    }
    await new Promise(resolve => setTimeout(resolve, 1_000));
  }
  console.error("[startup] Web service did not become healthy within 90 seconds; background workers will not start.");
  return false;
}

process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));

launchWebServer();

const presenceEnabled = process.env.DISCORD_PRESENCE_ENABLED === "true";
const serverSetupEnabled = process.env.DISCORD_SERVER_SETUP_ENABLED === "true";
const discordBotEnabled = process.env.DISCORD_BOT_ENABLED === "true";
const yapperEnabled = process.env.YAPPER_BOT_ENABLED === "true";

if (presenceEnabled || serverSetupEnabled || discordBotEnabled || yapperEnabled) {
  if (await waitForWebReady()) {
    if (presenceEnabled || serverSetupEnabled || discordBotEnabled) {
      const required = ["DISCORD_BOT_TOKEN", "DISCORD_PRESENCE_GUILD_ID"];
      if (presenceEnabled) required.push("SNOOZER_PRESENCE_URL", "DISCORD_PRESENCE_INGEST_SECRET");
      const missing = required.filter(key => !process.env[key]);
      if (missing.length) {
        console.error("[startup] Discord worker is enabled but configuration is missing: " + missing.join(", ") + ". Website will remain available.");
      } else {
        launchDiscordWorker();
      }
    }
    if (yapperEnabled) {
      const required = ["YAPPER_BOT_TOKEN", "YAPPER_SERVER_ID", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
      const missing = required.filter(key => !process.env[key]);
      if (missing.length) {
        console.error("[startup] Yapper worker is enabled but configuration is missing: " + missing.join(", ") + ". Website will remain available.");
      } else {
        launchYapperWorker();
      }
    }
  }
} else {
  console.info("[startup] Discord and Yapper workers are disabled by their respective environment flags.");
}
