// Test-only helper: mounts the real panel bundle in jsdom with a fixture bridge.
const fs = require("node:fs");
const { JSDOM } = require("jsdom");
const { build } = require("esbuild");
const { fixture } = require("./fixtures");
const { assess, changeContext } = require("../src/assessment");
const { prepare, createFollowup } = require("../src/followup");

let bundleText;
async function bundle() {
  if (bundleText) return bundleText;
  const out = await build({
    entryPoints: ["ui/panel.js"],
    bundle: true,
    jsx: "automatic",
    write: false,
    plugins: [
      {
        name: "fixture-bridge",
        setup(b) {
          b.onResolve({ filter: /^@forge\/bridge$/ }, () => ({
            path: "bridge",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: "export const {invoke,view,router}=window.fixtureBridge;",
          }));
        },
      },
    ],
  });
  bundleText = out.outputFiles[0].text;
  return bundleText;
}

const AI_ON = { enabled: true, tier: "free", dailyLimit: 40, usedToday: 0 };
const cite = [{ ref: "S1", title: "Validation plan", path: "/browse/DEMO-2" }];

async function mount({
  f = fixture(),
  aiStatus = AI_ON,
  analyze = undefined,
  context = undefined,
  analyzeFirst = true,
  module = "",
  aiConsent = "auto",
  invokes = {},
} = {}) {
  const dom = new JSDOM(fs.readFileSync("static/index.html", "utf8"), {
    url: "https://fictional.example/",
    runScripts: "outside-only",
  });
  const { window } = dom;
  const doc = window.document;
  const calls = [];
  const opened = [];
  window.fixtureBridge = {
    view: {
      getContext: async () => ({
        siteUrl: "https://fictional.example",
        ...(module ? { moduleKey: module } : {}),
        extension: {
          issue: { key: "DEMO-1" },
          project: { id: "8" },
          ...(module === "changelens-epic-report"
            ? { type: "jira:projectPage" }
            : {}),
          ...(module === "changelens-setup" ? { type: "jira:globalPage" } : {}),
        },
      }),
    },
    router: { open: async (path) => opened.push(path) },
    invoke: async (name, payload = {}) => {
      calls.push({ name, payload });
      if (invokes[name]) return invokes[name](payload);
      if (name === "aiStatus") return aiStatus;
      if (name === "context")
        return context ? context() : changeContext(f.api, "1");
      if (name === "analyze") return analyze ? analyze() : assess(f.api, "1");
      if (name === "draft")
        return prepare(f.api, "me", "1", payload.findingId, f.store);
      if (name === "create")
        return createFollowup(f.api, f.store, "me", "1", payload);
      if (name === "aiExplain")
        return {
          kind: "explain",
          summary: "The plan is stale.",
          whyItMatters: "It tests the old revision.",
          nextSteps: [],
          citations: cite,
          findingId: payload.findingId,
        };
      if (name === "aiAsk")
        return {
          kind: "ask",
          answer: "Check the plan first.",
          citations: cite,
        };
      if (name === "aiGaps")
        return {
          kind: "gaps",
          reviewed: true,
          calls: 2,
          dropped: { unverifiedQuotes: 0, rejectedByReview: 0 },
          gaps: [],
        };
      if (name === "aiRisks") return { kind: "risks", risks: [] };
      throw new Error("Unexpected invocation " + name);
    },
  };
  const until = async (fn, what = "condition") => {
    for (let i = 0; i < 300; i++) {
      if (fn()) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("Timed out waiting for " + what);
  };
  window.eval(await bundle());
  const t = {
    f,
    window,
    doc,
    calls,
    opened,
    until,
    text: () => doc.body.textContent,
    buttons: (re, root = doc) =>
      [...root.querySelectorAll("button")].filter((b) =>
        re.test(b.textContent),
      ),
    button: (re, root = doc) => t.buttons(re, root)[0],
    articles: () => [...doc.querySelectorAll("article")],
    aiDone: () => {
      const sec = doc.querySelector('[aria-label="AI-found gaps"]');
      return Boolean(
        sec &&
        !sec.querySelector(".cl-rv-loading") &&
        !sec.querySelector('[role="alertdialog"]') &&
        (sec.querySelector(".cl-coverage-meta") ||
          sec.querySelector('[role="alert"]')),
      );
    },
    // The AI step that follows an analysis: confirm consent, wait for the result.
    settleAi: async () => {
      if (!doc.querySelector('[aria-label="AI-found gaps"]')) return;
      await until(
        () => doc.querySelector('[role="alertdialog"]') || t.aiDone(),
        "AI step",
      );
      const send = [...doc.querySelectorAll("button")].find((b) =>
        /Send and continue/.test(b.textContent),
      );
      if (send) send.click();
      await until(() => t.aiDone(), "AI result");
    },
    settled: async () => {
      await until(() => !doc.querySelector("#analyze")?.disabled, "idle");
    },
    analyze: async () => {
      doc.querySelector("#analyze").click();
      await until(
        () =>
          doc.querySelector(
            "#results .cl-rv-summary, #results [role='alert']",
          ) || doc.querySelector("[role='alert']"),
        "analysis",
      );
      await t.settled();
      if (aiConsent === "auto") await t.settleAi();
    },
    close: () => window.close(),
  };
  if (analyzeFirst) await t.analyze();
  return t;
}

module.exports = { mount, fixture, AI_ON };
