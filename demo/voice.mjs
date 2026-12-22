// Generates voice lines with a free neural voice (Microsoft Edge online voices via edge-tts).
// Existing files in audio/ are kept, so you can drop in your own ElevenLabs clips with the same ids.
//   node voice.mjs [--voice en-US-AndrewMultilingualNeural] [--rate +2%] [--force]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : (process.argv[i + 1] ?? true); };
const VOICE = arg("voice", "en-US-AriaNeural");
const RATE = arg("rate", "+10%");
const PITCH = arg("pitch", "-3Hz");
const FORCE = process.argv.includes("--force");
const dir = path.join(here, "audio");
fs.mkdirSync(dir, { recursive: true });

const read = (f) => JSON.parse(fs.readFileSync(path.join(here, f), "utf8"));
const lines = [...read("narration.json").filter((s) => ["s1", "s9"].includes(s.id)), ...read("live-script.json")];

for (const l of lines) {
  const out = path.join(dir, `${l.id}.mp3`);
  if (!FORCE && fs.existsSync(out)) { console.log("keep", l.id); continue; }
  let r;
  for (let attempt = 1; attempt <= 8; attempt++) {
    r = spawnSync("python", ["-m", "edge_tts", "--voice", VOICE, `--rate=${RATE}`, `--pitch=${PITCH}`, "--text", l.text, "--write-media", out], { encoding: "utf8" });
    if (r.status === 0) break;
    console.warn(`retry ${l.id} (${attempt})`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000 + attempt * 1500);
  }
  if (r.status !== 0) { console.error(`failed ${l.id}`, r.stderr.slice(-500)); process.exit(1); }
  console.log("voice", l.id, `${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}

