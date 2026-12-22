// Records a real-time, narrated walkthrough of the live preview (Priya's scenario) and stitches
// intro slide + live session + outro slide into out/impacttrail-demo.mp4.
//   1) preview must be running:  node scripts/preview.js   (from the repo root, NODE_USE_ENV_PROXY=1)
//   2) node voice.mjs            (or put your own audio/<id>.mp3 files there)
//   3) node live.mjs
import { chromium } from "playwright-core";
import ffmpegPath from "ffmpeg-static";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "out");
const FRAMES = path.join(OUT, "live-frames");
const BASE = "http://127.0.0.1:4173/A/";
const PAD = 0.7; // seconds after each voice line
const MAX_SECONDS = 175;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const beats = JSON.parse(fs.readFileSync(path.join(here, "live-script.json"), "utf8"));
const durationOf = (file) => {
  const r = spawnSync(ffmpegPath, ["-i", file], { encoding: "utf8" });
  const m = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(r.stderr || "");
  if (!m) throw new Error(`Cannot read duration of ${file}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
};
for (const b of beats) {
  b.file = ["mp3", "wav", "m4a"].map((e) => path.join(here, "audio", `${b.id}.${e}`)).find((f) => fs.existsSync(f));
  if (!b.file) throw new Error(`Missing voice file audio/${b.id}.mp3. Run: node voice.mjs`);
  b.voice = durationOf(b.file);
}
const liveEstimate = beats.reduce((a, b) => a + b.voice + PAD, 0);
console.log(`live session ~${liveEstimate.toFixed(0)}s`);
if (liveEstimate > MAX_SECONDS - 20) throw new Error("Live part too long for the 3:00 limit");

fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });

// ---------- in-page overlay: cursor, ripple, captions, spotlight, brand rename ----------
const overlay = () => {
  const NAME = "ImpactTrail AI";
  const fix = (root) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.includes("ChangeLens")) n.nodeValue = n.nodeValue.replaceAll(/ChangeLens( AI)?/g, NAME);
  };
  const css = `
    #ov-cursor{position:fixed;left:0;top:0;width:30px;height:30px;z-index:2147483647;pointer-events:none;opacity:0;filter:drop-shadow(0 3px 5px rgba(0,0,0,.45));transition:transform .7s cubic-bezier(.45,.05,.2,1),opacity .3s}
    .ov-ripple{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #6366f1;z-index:2147483646;pointer-events:none;animation:ovr .55s ease-out forwards}
    @keyframes ovr{from{transform:scale(.5);opacity:1}to{transform:scale(4);opacity:0}}
    #ov-cap{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);max-width:1040px;text-align:center;padding:10px 24px;border-radius:14px;background:rgba(6,10,28,.86);color:#fff;font:600 23px/1.3 "Segoe UI",system-ui,sans-serif;z-index:2147483645;pointer-events:none;opacity:0;transition:opacity .2s;border:1px solid rgba(255,255,255,.12)}
    #ov-spot{position:fixed;border:4px solid #fbbf24;border-radius:14px;box-shadow:0 0 0 2px rgba(10,15,36,.25),0 0 26px rgba(251,191,36,.7);z-index:2147483644;pointer-events:none;opacity:0;transition:all .35s ease}
    #ov-spot.green{border-color:#34d399;box-shadow:0 0 26px rgba(52,211,153,.7)} #ov-spot.red{border-color:#f87171;box-shadow:0 0 26px rgba(248,113,113,.7)}
    #ov-lab{position:absolute;left:12px;top:-44px;white-space:nowrap;padding:5px 14px;border-radius:999px;background:#fbbf24;color:#1c1400;font:800 19px "Segoe UI",system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35)}
    #ov-spot.green #ov-lab{background:#34d399;color:#022014} #ov-spot.red #ov-lab{background:#f87171;color:#2a0707}
    #ov-spot.below #ov-lab{top:auto;bottom:-44px}
    ::-webkit-scrollbar{display:none}`;
  const start = () => {
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    document.body.insertAdjacentHTML("beforeend", `<svg id="ov-cursor" viewBox="0 0 24 24"><path d="M3 2l15 8.5-6.5 1.8L8.2 19z" fill="#fff" stroke="#111" stroke-width="1.3"/></svg><div id="ov-cap"></div><div id="ov-spot"><div id="ov-lab"></div></div>`);
    fix(document.body); document.title = document.title.replaceAll(/ChangeLens( AI)?/g, NAME);
    new MutationObserver((ms) => { for (const m of ms) { if (m.type === "characterData") { if (m.target.nodeValue.includes("ChangeLens")) m.target.nodeValue = m.target.nodeValue.replaceAll(/ChangeLens( AI)?/g, NAME); } else m.addedNodes.forEach((n) => { if (n.nodeType === 1) fix(n); else if (n.nodeType === 3 && n.nodeValue.includes("ChangeLens")) n.nodeValue = n.nodeValue.replaceAll(/ChangeLens( AI)?/g, NAME); }); } }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);
  const $ = (id) => document.getElementById(id);
  window.__ov = {
    move(x, y, ms) { const c = $("ov-cursor"); c.style.opacity = 1; c.style.transitionDuration = `${ms}ms,.3s`; c.style.transform = `translate(${x - 3}px,${y - 2}px)`; },
    click(x, y) { const r = document.createElement("div"); r.className = "ov-ripple"; r.style.left = `${x}px`; r.style.top = `${y}px`; document.body.appendChild(r); setTimeout(() => r.remove(), 700); },
    caption(t) { const c = $("ov-cap"); if (!t) { c.style.opacity = 0; return; } c.textContent = t; c.style.opacity = 1; },
    spot(o) { const s = $("ov-spot"); s.className = (o.color || "") + (o.y < 70 ? " below" : ""); s.style.left = `${o.x}px`; s.style.top = `${o.y}px`; s.style.width = `${o.w}px`; s.style.height = `${o.h}px`; $("ov-lab").textContent = o.label || ""; $("ov-lab").style.display = o.label ? "block" : "none"; s.style.opacity = 1; },
    unspot() { $("ov-spot").style.opacity = 0; },
  };
};

const browser = await chromium.launch({ channel: "msedge", args: ["--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1920 / 1440 });
await ctx.addInitScript(overlay);
const page = await ctx.newPage();

// ---------- helpers ----------
const ov = (fn, arg) => page.evaluate(fn, arg);
async function scrollTo(loc, frac = 0.3) {
  await loc.first().evaluate((el, f) => window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - innerHeight * f, behavior: "smooth" }), frac);
  await sleep(900);
}
async function scrollTop() { await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" })); await sleep(900); }
async function spot(loc, label, color = "", pad = 8) {
  const b = await loc.first().boundingBox();
  if (!b) { console.warn("spot: no box for", label); return; }
  await ov((o) => window.__ov.spot(o), { x: b.x - pad, y: b.y - pad, w: b.width + 2 * pad, h: b.height + 2 * pad, label, color });
}
const unspot = () => ov(() => window.__ov.unspot());
async function moveClick(loc, { click = true } = {}) {
  const el = loc.first();
  let b = await el.boundingBox();
  if (!b || b.y < 80 || b.y + b.height > 740) { await scrollTo(el, 0.4); b = await el.boundingBox(); }
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await ov(([x, y]) => window.__ov.move(x, y, 700), [x, y]);
  await sleep(780);
  if (click) { await ov(([x, y]) => window.__ov.click(x, y), [x, y]); await el.click(); await sleep(250); }
}
const block = (parent, re) => parent.getByText(re).first().locator("xpath=..");
const card = (title) => page.locator("article").filter({ hasText: title }).first();
const summary = page.locator('[aria-label="Assessment summary"]');
const btn = (name, opts = {}) => page.getByRole("button", { name, ...opts }).first();
const waitSummary = (re) => page.waitForFunction((src) => new RegExp(src, "i").test(document.querySelector('[aria-label="Assessment summary"]')?.innerText.replace(/\s+/g, " ") || ""), re, { timeout: 20000 });

const T_PLAN = "Test plan revision differs", T_OWNER = "Validation owner missing", T_DECISION = "Decision needs review";
const gaps = page.locator('[aria-label="AI-found gaps"]');

// ---------- scenario beats (what happens on screen while each line is spoken) ----------
const actions = {
  async l1({ at }) {
    await at(0.08); await spot(page.getByText("Replace battery cooling sensor revision A with revision B").first(), "The change under review");
    await at(0.45); await spot(block(page, /Proposed revision/i), "Revision A to B", "red");
    await at(0.8); await unspot(); await moveClick(page.locator("#analyze"), { click: false });
  },
  async l2({ at }) {
    await at(0.3); await moveClick(page.locator("#analyze"));
    await waitSummary("Findings 3");
    await unspot();
    const tele = page.locator(".sim-rail-card").filter({ hasText: "Live execution telemetry" });
    await at(0.55); await spot(tele, "Live telemetry", "green", 6);
    await at(0.95); await unspot();
  },
  async l3({ at }) {
    await scrollTo(summary, 0.18);
    await at(0.15); await spot(summary, "3 findings from rules", "red");
    await at(0.3); await unspot(); await scrollTo(card(T_PLAN), 0.3);
    await at(0.52); await spot(card(T_PLAN), "Test plan still on Rev A", "red");
    await at(0.72); await scrollTo(card(T_DECISION), 0.3); await spot(card(T_DECISION), "Decision not updated", "red");
    await at(0.88); await scrollTo(card(T_OWNER), 0.3); await spot(card(T_OWNER), "No owner on validation", "red");
  },
  async l4({ at }) {
    await unspot(); await scrollTo(card(T_PLAN), 0.2);
    await at(0.08); await moveClick(card(T_PLAN).getByRole("button", { name: /View details/ }));
    await sleep(500);
    await at(0.3); await spot(block(card(T_PLAN), /Evidence/i), "Evidence", "");
    await at(0.55); await spot(block(card(T_PLAN), /Why it was flagged|Why/i), "Why it was flagged", "");
    await at(0.8); await spot(block(card(T_PLAN), /Suggested next step|Next step/i), "Suggested next step", "green");
  },
  async l5({ at }) {
    await unspot(); await scrollTo(btn("Send and continue"), 0.45);
    await at(0.45); await spot(btn("Send and continue").locator("xpath=../.."), "Consent comes first", "green");
    await at(0.9); await moveClick(btn("Send and continue"), { click: false });
  },
  async l6a({ at }) {
    await at(0.05); await moveClick(btn("Send and continue"));
    await unspot();
    await at(0.9);
    await gaps.getByText(/second AI pass|Not independently reviewed|No additional gaps/).first().waitFor({ timeout: 90000 });
  },
  async l6b({ at }) {
    const gap = gaps.locator("article").filter({ hasText: /85/ }).first();
    if (!(await gap.count())) console.warn("WARNING: AI did not return the 85 C gap this run; narration may not match. Re-run.");
    await scrollTo(gaps, 0.12);
    await at(0.2); await moveClick(gap.getByRole("button", { name: /View details/ }));
    await sleep(500);
    await at(0.45); await spot(gap, "Quotes copied word for word", "red");
    await at(0.8); await spot(gaps.getByText(/unverified/i).first(), "Found by AI, not by a rule", "", 6);
  },
  async l7({ at }) {
    await unspot();
    await scrollTo(card(T_PLAN), 0.2);
    await at(0.05); await moveClick(card(T_PLAN).getByRole("button", { name: "Create follow-up…" }));
    const form = page.locator('[aria-label="Follow-up"]');
    await form.waitFor(); await scrollTo(form, 0.12);
    await at(0.4); await spot(form, "A draft. Nothing written yet", "");
    await at(0.75); await unspot(); await moveClick(form.getByRole("button", { name: "Create follow-up", exact: true }));
    await page.getByText("Created and linked to this change.").first().waitFor({ timeout: 15000 });
  },
  async l8({ at }) {
    await at(0.02); await spot(page.getByText("Created and linked to this change.").first(), "Created and linked", "green");
    await at(0.2); await unspot(); await scrollTop();
    await at(0.55); await spot(page.locator(".sim-rail-card").filter({ hasText: "Forge KVS Receipt Store" }), "Duplicate guard", "green", 6);
  },
  async l9({ at }) {
    await unspot(); await scrollTop();
    await at(0.05); await moveClick(page.getByRole("button", { name: /DEMO-2 Owner/ }));
    await at(0.2); await moveClick(btn(/Re-analyze/)); await waitSummary("Findings 2");
    await spot(summary, "3 findings became 2", "green");
    await at(0.52); await unspot(); await moveClick(page.getByRole("button", { name: /Test Plan Rev/ }));
    await at(0.68); await moveClick(btn(/Re-analyze/)); await waitSummary("Findings 1");
    await spot(summary, "Now just 1", "green");
  },
  async l10({ at }) {
    await unspot();
    await at(0.2); await moveClick(page.getByRole("button", { name: /Page 11 Access/ }));
    await at(0.45); await moveClick(btn(/Re-analyze/));
    await waitSummary("Unable to verify 1");
    await spot(summary, "Unable to verify. Never a pass", "red");
  },
};

// ---------- record ----------
await page.goto(BASE);
await page.waitForSelector("#analyze");
await page.getByRole("button", { name: /Reset Scenario/ }).click();
await sleep(600);
await page.reload();
await page.waitForSelector("#analyze");
await sleep(700);
const cdp = await ctx.newCDPSession(page);
const frames = [];
let firstTs = null;
cdp.on("Page.screencastFrame", (f) => {
  const n = frames.length;
  fs.writeFileSync(path.join(FRAMES, `${String(n).padStart(6, "0")}.jpg`), Buffer.from(f.data, "base64"));
  frames.push(f.metadata.timestamp);
  if (firstTs === null) { firstTs = f.metadata.timestamp; console.log(`clock skew ${(Date.now() / 1000 - firstTs).toFixed(3)}s`); }
  cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
while (firstTs === null) { await ov(() => window.__ov.move(720, 500, 10)); await sleep(150); }
await sleep(400);

const starts = [];
for (const b of beats) {
  const t0 = Date.now();
  starts.push(t0 / 1000 - firstTs);
  const sentences = b.text.split(/(?<=[.?!])\s+/).filter(Boolean);
  const sum = sentences.reduce((a, s) => a + s.length, 0);
  (async () => {
    let off = 0.2;
    for (const s of sentences) {
      await sleep(Math.max(0, t0 + off * 1000 - Date.now()));
      await ov((t) => window.__ov.caption(t), s).catch(() => {});
      off += (s.length / sum) * (b.voice - 0.3);
    }
  })();
  const at = (f) => sleep(Math.max(0, t0 + f * b.voice * 1000 - Date.now()));
  try {
    await Promise.all([actions[b.id]({ at }), sleep(t0 + (b.voice + PAD) * 1000 - Date.now())]);
  } catch (e) {
    console.error(`beat ${b.id} failed:`, e.message.split("\n")[0]);
    await page.screenshot({ path: path.join(OUT, `fail-${b.id}.png`) });
  }
  const left = t0 + (b.voice + PAD) * 1000 - Date.now();
  if (left > 0) await sleep(left);
  console.log(`${b.id} start ${starts.at(-1).toFixed(1)}s took ${((Date.now() - t0) / 1000).toFixed(1)}s (voice ${b.voice.toFixed(1)}s)`);
}
await ov(() => window.__ov.caption("")); await unspot();
await sleep(1200);
await cdp.send("Page.stopScreencast");
await browser.close();

// ---------- assemble ----------
const list = [];
const files = fs.readdirSync(FRAMES).sort();
files.forEach((f, i) => {
  const d = i < files.length - 1 ? frames[i + 1] - frames[i] : 0.5;
  list.push(`file '${path.join(FRAMES, f).replaceAll("\\", "/")}'`, `duration ${Math.max(d, 0.001).toFixed(4)}`);
});
list.push(`file '${path.join(FRAMES, files.at(-1)).replaceAll("\\", "/")}'`);
fs.writeFileSync(path.join(OUT, "live-frames.txt"), list.join("\n"));
const liveSilent = path.join(OUT, "live-silent.mp4");
let r = spawnSync(ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", path.join(OUT, "live-frames.txt"), "-vf", "fps=30,scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "18", liveSilent], { encoding: "utf8" });
if (r.status !== 0) { console.error(r.stderr.slice(-1500)); process.exit(1); }

const liveLen = durationOf(liveSilent);
const inputs = ["-i", liveSilent, ...beats.flatMap((b) => ["-i", b.file])];
const filt = beats.map((b, i) => `[${i + 1}:a]adelay=${Math.round((starts[i] + 0.25) * 1000)}:all=1[a${i}]`).join(";");
const mix = beats.map((_, i) => `[a${i}]`).join("") + `amix=inputs=${beats.length}:normalize=0,apad[aout]`;
const live = path.join(OUT, "live.mp4");
r = spawnSync(ffmpegPath, ["-y", ...inputs, "-filter_complex", `${filt};${mix}`, "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-t", liveLen.toFixed(2), live], { encoding: "utf8" });
if (r.status !== 0) { console.error(r.stderr.slice(-1500)); process.exit(1); }
console.log(`live segment: ${liveLen.toFixed(1)}s`);

// intro + outro slides (same voice), then join
for (const [name, id] of [["intro", "s1"], ["outro", "s9"]]) {
  r = spawnSync("node", ["build.mjs", "--only", id, "--name", name], { cwd: here, encoding: "utf8" });
  if (r.status !== 0) { console.error(r.stdout, r.stderr); process.exit(1); }
}
const final = path.join(OUT, "impacttrail-demo.mp4");
r = spawnSync(ffmpegPath, ["-y", "-i", path.join(OUT, "intro.mp4"), "-i", live, "-i", path.join(OUT, "outro.mp4"), "-filter_complex", "[0:v][0:a][1:v][1:a][2:v][2:a]concat=n=3:v=1:a=1[v][a]", "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", final], { encoding: "utf8" });
if (r.status !== 0) { console.error(r.stderr.slice(-1500)); process.exit(1); }
const total = durationOf(final);
console.log(`FINAL ${final}  ${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, "0")} (${total.toFixed(1)}s)`);
if (total > 180) { console.error("Over 3:00!"); process.exit(1); }
