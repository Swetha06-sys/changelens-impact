const test = require("node:test");
const assert = require("node:assert/strict");
const { mount } = require("./ui-harness");
const { prepare, createFollowup } = require("../src/followup");
const { gapId } = require("../src/domain");

const quotes = [
  {
    ref: "S0",
    title: "DEMO-1: Epic",
    path: "/browse/DEMO-1",
    text: "Maximum coolant temperature: 85 C",
  },
  {
    ref: "S1",
    title: "Validation plan",
    path: "/wiki/pages/viewpage.action?pageId=11",
    text: "coolant temperature up to 70 C",
  },
];
const oneGap = () => {
  const gap = {
    id: "g1",
    title: "Test limit is below the new maximum temperature",
    detail: "The plan only tests to 70 C but the change allows 85 C.",
    nextStep: "Extend the thermal test range to cover 85 C.",
    reviewNote: "70 C against 85 C is a real conflict.",
    quotes,
  };
  return { ...gap, findingId: gapId(gap) };
};
const result = (extra = {}) => ({
  kind: "gaps",
  reviewed: true,
  calls: 2,
  dropped: { unverifiedQuotes: 1, rejectedByReview: 1 },
  gaps: [oneGap()],
  ...extra,
});
const aiRow = (t) =>
  t.articles().find((a) => /AI-found · unverified/.test(a.textContent));

test("Analyze shows rule findings at once, then asks consent and lists AI-found gaps", async () => {
  const t = await mount({
    aiConsent: "pending",
    invokes: { aiGaps: async () => result() },
  });
  try {
    assert.equal(
      t.articles().length,
      3,
      "rule findings are there before any AI answer",
    );
    const section = t.doc.querySelector('[aria-label="AI-found gaps"]');
    await t.until(
      () => section.querySelector('[role="alertdialog"]'),
      "consent",
    );
    assert.ok(
      !t.calls.some((c) => c.name === "aiGaps"),
      "nothing sent before consent",
    );
    assert.match(section.textContent, /Found by AI, not by rules/);

    t.button(/Send and continue/).click();
    await t.until(() => aiRow(t), "AI-found row");
    assert.equal(t.articles().length, 4);
    assert.match(section.textContent, /AI-found gaps \(1\)/);
    assert.match(section.textContent, /A second AI pass reviewed each gap/);
    assert.match(section.textContent, /not verified\s+findings/);
    assert.match(
      section.textContent,
      /1 suggestion\(s\) with unmatched quotes and 1 rejected on review were discarded/,
    );
    assert.match(
      t.doc.querySelector('[aria-label="Assessment summary"]').textContent,
      /AI-found gaps1/,
    );
    assert.match(
      t.doc.querySelector("#ai-assistant").textContent,
      /2 of 40 AI calls today/,
      "both calls are counted",
    );
  } finally {
    t.close();
  }
});

test("An AI-found gap shows its two quotes as evidence with working source links", async () => {
  const t = await mount({ invokes: { aiGaps: async () => result() } });
  try {
    const row = aiRow(t);
    assert.ok(row, "AI step already ran");
    assert.equal(
      row.querySelector(".cl-rv-fbody"),
      null,
      "collapsed by default",
    );
    t.button(/View details/, row).click();
    await t.until(() => aiRow(t).querySelector(".cl-rv-fbody"), "expanded");
    const text = aiRow(t).textContent;
    assert.match(text, /Evidence \(word-for-word quotes\)/);
    assert.match(text, /Maximum coolant temperature: 85 C/);
    assert.match(text, /coolant temperature up to 70 C/);
    assert.match(text, /Reviewer note: 70 C against 85 C/);
    assert.match(text, /Found by AI, not by a rule/);
    assert.doesNotMatch(text, /AI_SUGGESTED_GAP/);
    const links = [...aiRow(t).querySelectorAll(".cl-ai-quotes a")];
    assert.equal(links.length, 2);
    links[1].click();
    assert.deepEqual(t.opened, ["/wiki/pages/viewpage.action?pageId=11"]);
  } finally {
    t.close();
  }
});

test("Re-analyzing runs the AI step again without asking consent twice", async () => {
  const t = await mount({ invokes: { aiGaps: async () => result() } });
  try {
    assert.equal(t.calls.filter((c) => c.name === "aiGaps").length, 1);
    await t.analyze();
    assert.equal(t.calls.filter((c) => c.name === "aiGaps").length, 2);
    assert.equal(t.doc.querySelector('[role="alertdialog"]'), null);
  } finally {
    t.close();
  }
});

test("Creating a follow-up from an AI-found gap needs confirmation and includes the quotes", async () => {
  const t = await mount({
    invokes: {
      aiGaps: async () => result(),
      draft: (p) => prepare(t.f.api, "me", "1", p.findingId, t.f.store, p.gap),
      create: (p) => createFollowup(t.f.api, t.f.store, "me", "1", p),
    },
  });
  try {
    t.button(/View details/, aiRow(t)).click();
    await t.until(() => t.button(/Create follow-up…/, aiRow(t)), "action");
    t.button(/Create follow-up…/, aiRow(t)).click();
    await t.until(() => t.doc.querySelector("form.cl-form"), "draft form");
    assert.equal(t.f.created.length, 0, "opening the draft creates nothing");
    assert.match(t.text(), /Draft · Not created yet/);
    assert.equal(
      t.buttons(/Draft with AI/).length,
      0,
      "Draft with AI is for rule findings only",
    );
    const form = t.doc.querySelector("form.cl-form");
    assert.match(
      form.querySelector("textarea").value,
      /Maximum coolant temperature: 85 C/,
    );
    for (const s of form.querySelectorAll("select")) s.selectedIndex = 1;
    form.requestSubmit();
    await t.until(() => t.f.created.length === 1, "created after confirmation");
    assert.match(t.f.created[0][3], /AI-found gap \(unverified\)/);
    await t.until(() => /Created and linked/.test(t.text()), "outcome");
  } finally {
    t.close();
  }
});

test("An empty or unreviewed AI result makes no claim of safety", async () => {
  const t = await mount({
    invokes: {
      aiGaps: async () =>
        result({
          reviewed: false,
          calls: 1,
          gaps: [],
          dropped: { unverifiedQuotes: 0, rejectedByReview: 0 },
          note: "The second-pass review could not complete, so these gaps are not independently reviewed.",
        }),
    },
  });
  try {
    const text = t.doc.querySelector(
      '[aria-label="AI-found gaps"]',
    ).textContent;
    assert.match(
      text,
      /No additional gaps are supported by word-for-word quotes from two sources/,
    );
    assert.match(
      text,
      /not independently reviewed/i,
      "the note explains the skipped review",
    );
    assert.doesNotMatch(text, /^Not independently reviewed/m);
    assert.doesNotMatch(text, /\bsafe\b|approved|compliant/i);
    assert.equal(aiRow(t), undefined);
  } finally {
    t.close();
  }
});

test("A failed AI step keeps rule findings and offers a retry", async () => {
  let n = 0;
  const t = await mount({
    aiConsent: "pending",
    invokes: {
      aiGaps: async () => {
        n++;
        if (n === 1)
          throw new Error(
            "The AI model is busy right now. Try again in a minute.",
          );
        return result();
      },
    },
  });
  try {
    await t.until(() => t.button(/Send and continue/), "consent");
    t.button(/Send and continue/).click();
    await t.until(() => /model is busy/.test(t.text()), "error");
    assert.equal(t.articles().length, 3, "rule findings are unaffected");
    assert.match(t.text(), /Rule-based findings above are unaffected/);
    t.button(/Retry AI analysis/).click();
    await t.until(() => aiRow(t), "retry succeeded");
  } finally {
    t.close();
  }
});

test("With AI off only rule findings are shown, with a note", async () => {
  const t = await mount({ aiStatus: { enabled: false } });
  try {
    assert.equal(t.articles().length, 3);
    assert.match(
      t.text(),
      /AI gap analysis is off, so only rule-based findings are shown/,
    );
    assert.equal(t.doc.querySelector('[aria-label="AI-found gaps"]'), null);
    assert.ok(!t.calls.some((c) => c.name === "aiGaps"));
  } finally {
    t.close();
  }
});

test("Free-tier refusal on a non-demo item is explained, not hidden", async () => {
  const t = await mount({
    invokes: {
      aiGaps: async () => {
        throw new Error(
          "Free-tier AI is limited to ImpactTrail demo items (label changelens-demo-seed).",
        );
      },
    },
  });
  try {
    assert.match(t.text(), /Free-tier AI is limited to ImpactTrail demo items/);
    assert.equal(t.articles().length, 3);
  } finally {
    t.close();
  }
});
