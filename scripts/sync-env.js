// Pushes variables from .env into the Forge environment so .env stays the single place you edit.
// Usage: node scripts/sync-env.js [--env production] [--deploy]
// Values are never printed. The key is stored as an encrypted Forge variable.
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

const SETTINGS = {
  OPENAI_API_KEY: { encrypt: true },
  OPENAI_BASE_URL: { encrypt: false },
  OPENAI_MODEL: { encrypt: false },
  AI_TIER: { encrypt: false },
  AI_DAILY_LIMIT: { encrypt: false },
};
const SAFE_VALUE = /^[A-Za-z0-9_.:/-]+$/;

function parseEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2").trim();
  }
  return out;
}

function plan(vars) {
  const steps = [];
  const problems = [];
  for (const [name, value] of Object.entries(vars)) {
    if (!SETTINGS[name]) {
      problems.push(`${name}: not a ChangeLens setting, ignored`);
      continue;
    }
    if (!value) {
      problems.push(`${name}: empty, skipped`);
      continue;
    }
    if (!SAFE_VALUE.test(value)) {
      problems.push(
        `${name}: contains characters that are not allowed, skipped`,
      );
      continue;
    }
    steps.push({ name, value, encrypt: SETTINGS[name].encrypt });
  }
  return { steps, problems };
}

function run(args) {
  // Every argument is allow-listed or validated above, so a plain command string is safe.
  return spawnSync(`npx.cmd ${args.join(" ")}`, {
    encoding: "utf8",
    shell: true,
  });
}

function main() {
  const argv = process.argv.slice(2);
  const envIndex = argv.indexOf("--env");
  const environment = envIndex >= 0 ? argv[envIndex + 1] : "production";
  if (!/^[a-z0-9-]+$/.test(environment || "")) {
    console.error("Invalid --env value.");
    process.exit(1);
  }
  if (!fs.existsSync(".env")) {
    console.error(
      "No .env file found. Copy .env.example to .env and fill it in.",
    );
    process.exit(1);
  }
  const { steps, problems } = plan(parseEnv(fs.readFileSync(".env", "utf8")));
  for (const p of problems) console.log("note:", p);
  if (!steps.some((s) => s.name === "OPENAI_API_KEY"))
    console.log("note: OPENAI_API_KEY is not set, so AI stays off.");

  let failed = false;
  for (const s of steps) {
    const args = ["forge", "variables", "set"];
    if (s.encrypt) args.push("--encrypt");
    args.push(s.name, s.value, "-e", environment);
    const r = run(args);
    if (r.status === 0)
      console.log(
        `set ${s.name}${s.encrypt ? " (encrypted)" : ""} in ${environment}`,
      );
    else {
      failed = true;
      console.log(`FAILED to set ${s.name}. Run again, or check forge login.`);
    }
  }
  if (failed) process.exit(1);

  if (argv.includes("--deploy")) {
    console.log("deploying…");
    const d = run(["forge", "deploy", "-e", environment, "--non-interactive"]);
    console.log(d.status === 0 ? "deployed" : "deploy FAILED");
    if (d.status !== 0) process.exit(1);
  } else {
    console.log(
      "Run `npm run env:deploy` (or forge deploy) for changes to take effect.",
    );
  }
}

module.exports = { parseEnv, plan };
if (require.main === module) main();
