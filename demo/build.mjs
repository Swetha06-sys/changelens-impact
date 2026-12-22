// Builds the ChangeLens demo video.
//   node build.mjs                      -> uses ./audio/<sceneId>.(mp3|wav|m4a) if present, else estimates timing
//   node build.mjs --audio audio-placeholder
//   node build.mjs --fps 30 --stills    -> also writes one PNG per scene to out/stills for quick review
import { chromium } from "playwright-core";
import ffmpegPath from "ffmpeg-static";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : (process.argv[i + 1]?.startsWith("--") || process.argv[i + 1] === undefined ? true : process.argv[i + 1]); };
const FPS = Number(arg("fps", 30));
const AUDIO_DIR = path.resolve(here, arg("audio", "audio"));
const ONLY = arg("only", "") ? String(arg("only")).split(",") : null;
const NAME = arg("name", "changelens-demo");
const OUT = path.join(here, "out");
const MAX_SECONDS = 175; // hard guard: submission limit is 3:00
const PAD = 0.7; // seconds of breathing room after each scene's voice line
const MIN_SCENE = 4;
fs.mkdirSync(OUT, { recursive: true });

const narration = JSON.parse(fs.readFileSync(path.join(here, "narration.json"), "utf8")).filter((s) => !ONLY || ONLY.includes(s.id));

function audioFor(id) {
  for (const ext of ["mp3", "wav", "m4a"]) {
    const f = path.join(AUDIO_DIR, `${id}.${ext}`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}
function durationOf(file) {
  const r = spawnSync(ffmpegPath, ["-i", file], { encoding: "utf8" });
  const m = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(r.stderr || "");
  if (!m) throw new Error(`Cannot read duration of ${file}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

let cursor = 0;
let haveAllAudio = true;
const timeline = narration.map((s) => {
  const file = audioFor(s.id);
  if (!file) haveAllAudio = false;
  const voice = file ? durationOf(file) : s.text.split(/\s+/).length / 2.5;
  const dur = Math.max(MIN_SCENE, voice + PAD);
  const row = { ...s, file, voice, start: cursor, dur };
  cursor += dur;
  return row;
});
const total = cursor;
console.log(timeline.map((s) => `${s.id}  start ${s.start.toFixed(1)}s  dur ${s.dur.toFixed(1)}s  ${s.file ? "audio" : "estimate"}`).join("\n"));
console.log(`TOTAL ${total.toFixed(1)}s (${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, "0")}) ${haveAllAudio ? "(from audio)" : "(estimated, no full audio yet)"}`);
if (total > MAX_SECONDS) {
  console.error(`Too long: ${total.toFixed(1)}s > ${MAX_SECONDS}s. Shorten the narration or regenerate faster audio.`);
  process.exit(1);
}

const stage = { width: 1920, height: 1080 };
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: stage, deviceScaleFactor: 1 });
await page.addInitScript((tl) => { window.TIMELINE = tl; }, timeline.map(({ id, start, dur, text }) => ({ id, start, dur, text })));
await page.goto(pathToFileURL(path.join(here, "stage", "index.html")).href);
await page.evaluate(() => window.ready);
await page.evaluate(() => document.fonts.ready);

if (arg("stills", false)) {
  fs.mkdirSync(path.join(OUT, "stills"), { recursive: true });
  for (const s of timeline) {
    for (const f of [0.35, 0.65, 0.95]) {
      await page.evaluate((t) => window.renderAt(t), s.start + s.dur * f);
      await page.screenshot({ path: path.join(OUT, "stills", `${s.id}-${Math.round(f * 100)}.png`) });
    }
  }
  console.log("stills written to out/stills");
  await browser.close();
  process.exit(0);
}

const silent = path.join(OUT, `${NAME}-silent.mp4`);
const enc = spawn(ffmpegPath, ["-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", silent], { stdio: ["pipe", "ignore", "ignore"] });
const frames = Math.round(total * FPS);
const t0 = Date.now();
for (let i = 0; i < frames; i++) {
  await page.evaluate((t) => window.renderAt(t), i / FPS);
  const buf = await page.screenshot({ type: "jpeg", quality: 92 });
  if (!enc.stdin.write(buf)) await new Promise((r) => enc.stdin.once("drain", r));
  if (i % 300 === 0) console.log(`frame ${i}/${frames}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
enc.stdin.end();
await new Promise((r) => enc.on("close", r));
await browser.close();
console.log("silent video:", silent);

if (!haveAllAudio) {
  console.log("No complete voiceover yet. Add audio/s1..s9 files and run again to get the final MP4.");
  process.exit(0);
}

// Mix per-scene voice lines at their scene start (+0.15s)
const final = path.join(OUT, `${NAME}.mp4`);
const inputs = ["-i", silent, ...timeline.flatMap((s) => ["-i", s.file])];
const filters = timeline.map((s, i) => `[${i + 1}:a]adelay=${Math.round((s.start + 0.15) * 1000)}:all=1[a${i}]`).join(";");
const mix = timeline.map((_, i) => `[a${i}]`).join("") + `amix=inputs=${timeline.length}:normalize=0,apad[aout]`;
const r = spawnSync(ffmpegPath, ["-y", ...inputs, "-filter_complex", `${filters};${mix}`, "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-t", total.toFixed(2), final], { encoding: "utf8" });
if (r.status !== 0) { console.error(r.stderr.slice(-2000)); process.exit(1); }
console.log(`final: ${final}  length ${durationOf(final).toFixed(1)}s`);
