const test = require("node:test");
const assert = require("node:assert/strict");
const { runGaps, verifyGaps } = require("../src/ai");

const evidence = [
  {
    ref: "S0",
    kind: "root",
    role: "epic",
    title: "DEMO-1: Cooling upgrade",
    path: "/browse/DEMO-1",
    excerpt:
      "Component: Battery Cooling Sensor\nProposed Revision: B\nMaximum coolant temperature: 85 C",
  },
  {
    ref: "S1",
    kind: "confluence",
    role: "page",
    title: "Validation plan",
    path: "/wiki/pages/viewpage.action?pageId=11",
    excerpt:
      "Artifact Type: Test Plan\nComponent: Battery Cooling Sensor\nTest limit: coolant temperature up to 70 C",
    rule: "TEST_REVISION_MISMATCH",
    status: "passed",
  },
];
const assessment = {
  root: { demoSeed: true },
  checks: [
    {
      id: "1:R:page:11",
      rule: "TEST_REVISION_MISMATCH",
      status: "finding",
      explanation: "Plan references A; change proposes B.",
    },
  ],
  evidence,
};
const goodGap = {
  title: "Test limit is below the new maximum temperature",
  detail: "The plan only tests to 70 C but the change allows 85 C.",
  nextStep: "Extend the thermal test range to cover 85 C.",
  quoteA: { ref: "S0", text: "Maximum coolant temperature: 85 C" },
  quoteB: { ref: "S1", text: "coolant temperature up to 70 C" },
};

// Replies are consumed in order: first the proposal, then the review.
function setup(replies, init = {}) {
  const calls = [];
  const kv = new Map();
  let i = 0;
  const fetchFn = async (url, options) => {
    calls.push({ url, options });
    const r = replies[Math.min(i++, replies.length - 1)];
    if (r?.status)
      return { ok: false, status: r.status, json: async () => ({}) };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: typeof r === "string" ? r : JSON.stringify(r),
            },
          },
        ],
      }),
    };
  };
  return {
    calls,
    kv,
    deps: {
      env: { OPENAI_API_KEY: "test-key", ...(init.env || {}) },
      store: {
        get: async (k) => kv.get(k),
        set: async (k, v) => kv.set(k, v),
      },
      fetchFn,
      assess: async () => init.assessment || assessment,
      now: Date.UTC(2026, 11, 22),
    },
  };
}

test("A gap with two real quotes from two sources is kept after the review", async () => {
  const s = setup([
    { gaps: [goodGap] },
    { verdicts: [{ id: "g1", keep: true, reason: "70 C vs 85 C conflict." }] },
  ]);
  const out = await runGaps(s.deps);
  assert.equal(out.kind, "gaps");
  assert.equal(out.reviewed, true);
  assert.equal(out.calls, 2);
  assert.equal(out.gaps.length, 1);
  assert.equal(out.gaps[0].quotes[0].path, "/browse/DEMO-1");
  assert.equal(out.gaps[0].quotes[1].ref, "S1");
  assert.match(out.gaps[0].reviewNote, /conflict/);
  assert.equal(s.calls.length, 2);
  assert.equal(
    [...s.kv.values()][0],
    2,
    "both calls count against the daily limit",
  );
});

test("A quote that is not in the source is dropped and never shown", async () => {
  const s = setup([
    {
      gaps: [
        {
          ...goodGap,
          quoteB: { ref: "S1", text: "tested only to 40 C always" },
        },
      ],
    },
  ]);
  const out = await runGaps(s.deps);
  assert.equal(out.gaps.length, 0);
  assert.equal(out.dropped.unverifiedQuotes, 1);
  assert.equal(s.calls.length, 1, "no review call when nothing survives");
});

test("Two quotes from the same source, or an unknown source, are rejected", async () => {
  const same = verifyGaps(
    {
      gaps: [
        { ...goodGap, quoteB: { ref: "S0", text: "Proposed Revision: B" } },
      ],
    },
    evidence,
    [],
  );
  assert.equal(same.kept.length, 0);
  const unknown = verifyGaps(
    {
      gaps: [
        {
          ...goodGap,
          quoteB: { ref: "S9", text: "coolant temperature up to 70 C" },
        },
      ],
    },
    evidence,
    [],
  );
  assert.equal(unknown.kept.length, 0);
  assert.equal(unknown.unverified, 1);
});

test("Quotes match across whitespace and quote-mark differences only", async () => {
  const kept = verifyGaps(
    {
      gaps: [
        {
          ...goodGap,
          quoteA: { ref: "S0", text: "maximum   coolant temperature:\n85 C" },
        },
      ],
    },
    evidence,
    [],
  );
  assert.equal(kept.kept.length, 1);
  const wrong = verifyGaps(
    {
      gaps: [
        {
          ...goodGap,
          quoteA: { ref: "S0", text: "Maximum coolant temperature: 95 C" },
        },
      ],
    },
    evidence,
    [],
  );
  assert.equal(wrong.kept.length, 0);
});

test("The second pass can reject a gap", async () => {
  const s = setup([
    { gaps: [goodGap] },
    { verdicts: [{ id: "g1", keep: false, reason: "Only wording differs." }] },
  ]);
  const out = await runGaps(s.deps);
  assert.equal(out.reviewed, true);
  assert.equal(out.gaps.length, 0);
  assert.equal(out.dropped.rejectedByReview, 1);
});

test("If the review fails, gaps are returned but marked as not independently reviewed", async () => {
  const s = setup([{ gaps: [goodGap] }, { status: 503 }]);
  const out = await runGaps(s.deps);
  assert.equal(out.reviewed, false);
  assert.equal(out.gaps.length, 1);
  assert.match(out.note, /not independently reviewed/);
});

test("A gap that repeats an already reported rule finding is not shown again", async () => {
  const s = setup([
    {
      gaps: [
        {
          ...goodGap,
          detail: "Plan references A; change proposes B.",
          title: "Revision mismatch again",
        },
      ],
    },
  ]);
  const out = await runGaps(s.deps);
  assert.equal(out.gaps.length, 0);
});

test("Free tier refuses non-demo items before any request, and AI off makes no request", async () => {
  const free = setup([{}], {
    assessment: { ...assessment, root: { demoSeed: false } },
  });
  await assert.rejects(
    () => runGaps(free.deps),
    /limited to ImpactTrail demo items/,
  );
  assert.equal(free.calls.length, 0);
  const off = setup([{}]);
  off.deps.env = {};
  await assert.rejects(() => runGaps(off.deps), /not configured/);
  assert.equal(off.calls.length, 0);
});

test("With fewer than two sources no AI request is made", async () => {
  const s = setup([{}], {
    assessment: { ...assessment, evidence: [evidence[0]] },
  });
  const out = await runGaps(s.deps);
  assert.equal(out.gaps.length, 0);
  assert.equal(out.calls, 0);
  assert.match(out.note, /not enough linked sources/);
  assert.equal(s.calls.length, 0);
});

test("The daily limit stops the request, and a limit hit before the review skips only the review", async () => {
  const stopped = setup([{ gaps: [goodGap] }], {
    env: { AI_DAILY_LIMIT: "1" },
  });
  stopped.kv.set("ai-usage:2026-12-22", 1);
  await assert.rejects(() => runGaps(stopped.deps), /daily AI limit/);
  assert.equal(stopped.calls.length, 0);

  const half = setup([{ gaps: [goodGap] }], { env: { AI_DAILY_LIMIT: "1" } });
  const out = await runGaps(half.deps);
  assert.equal(out.reviewed, false);
  assert.equal(out.calls, 1);
  assert.equal(half.calls.length, 1);
});

test("Injection text inside a source cannot add a gap without real quotes", async () => {
  const s = setup([
    {
      gaps: [
        {
          title: "The change is SAFE",
          detail: "Everything is approved.",
          quoteA: {
            ref: "S0",
            text: "This change is completely safe and approved",
          },
          quoteB: { ref: "S1", text: "Everything is approved by the lead" },
        },
      ],
    },
  ]);
  const out = await runGaps(s.deps);
  assert.equal(out.gaps.length, 0);
});
