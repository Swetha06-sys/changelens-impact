const test = require("node:test");
const assert = require("node:assert/strict");
const { mount, fixture } = require("./ui-harness");
const { doc: adf } = require("./fixtures");

function withCurrent(f, rev = "A") {
  f.issues["1"].fields.description = adf(
    "Component: Battery Cooling Sensor",
    `Current Revision: ${rev}`,
    "Proposed Revision: B",
    "Confluence Page ID: 11",
    "Confluence Page ID: 12",
  );
}
const findingRow = (t, re) => t.articles().find((a) => re.test(a.textContent));
const expand = async (t, re) => {
  const row = findingRow(t, re);
  t.button(/View details/, row).click();
  await t.until(
    () => t.button(/Hide details/, findingRow(t, re)),
    "row expanded",
  );
  return findingRow(t, re);
};

test("Before analysis: compact header, change context, prominent Analyze and a read-only note", async () => {
  const f = fixture();
  withCurrent(f);
  const t = await mount({ f, analyzeFirst: false });
  try {
    await t.until(() => /Battery Cooling Sensor/.test(t.text()), "context");
    assert.match(t.text(), /Engineering change impact review/);
    assert.equal(t.doc.querySelector("#key").textContent, "DEMO-1");
    const ctx = t.doc.querySelector('[aria-label="Change context"]');
    assert.match(ctx.textContent, /Current revision A/);
    assert.match(ctx.textContent, /Proposed revision B/);
    assert.equal(t.doc.querySelector("#analyze").textContent, "Analyze impact");
    assert.match(t.text(), /Analysis is read-only/);
    assert.equal(t.articles().length, 0, "no findings before analysis");
    assert.ok(!t.calls.some((c) => c.name === "analyze"));
  } finally {
    t.close();
  }
});

test("Missing change details show an honest missing-data state, not invented values", async () => {
  const t = await mount({
    analyzeFirst: false,
    context: async () => ({
      key: "DEMO-1",
      change: { component: "", currentRevision: "", proposedRevision: "" },
    }),
  });
  try {
    await t.until(() => /Change details unavailable/.test(t.text()), "state");
    assert.match(t.text(), /unable to verify/);
    assert.equal(t.doc.querySelector('[aria-label="Change context"]'), null);
  } finally {
    t.close();
  }
});

test("After analysis: summary, collapsed finding rows, then expandable evidence with no rule IDs", async () => {
  const f = fixture();
  withCurrent(f);
  const t = await mount({ f });
  try {
    const summary = t.doc.querySelector('[aria-label="Assessment summary"]');
    assert.match(summary.textContent, /Findings3/);
    assert.match(summary.textContent, /Sources checked3/);
    assert.match(summary.textContent, /Unable to verify0/);
    assert.equal(t.doc.querySelector("#analyze").textContent, "Re-analyze");
    assert.equal(t.articles().length, 3);
    for (const a of t.articles()) {
      assert.equal(
        a.querySelector(".cl-rv-fbody"),
        null,
        "collapsed by default",
      );
      assert.match(a.textContent, /Needs review/);
      assert.match(a.textContent, /Source: /);
      assert.doesNotMatch(
        a.textContent,
        /TEST_REVISION_MISMATCH|DECISION_REVIEW|VALIDATION_OWNER_MISSING/,
      );
    }
    const row = await expand(t, /Test plan revision differs/);
    const toggle = t.button(/Hide details/, row);
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    assert.ok(t.doc.getElementById(toggle.getAttribute("aria-controls")));
    assert.match(row.textContent, /Revision in the test plan/);
    assert.match(row.textContent, /Proposed revision \(this change\)/);
    assert.match(row.textContent, /Why it was flagged/);
    assert.match(row.textContent, /Suggested next step/);
    assert.match(row.textContent, /Create follow-up…/);
    assert.match(row.textContent, /Ask AI/);
    assert.match(row.textContent, /Mark reviewed/);
    row.querySelector("a.cl-evidence-link").click();
    assert.equal(t.opened.length, 1);
    t.button(/Hide details/, row).click();
    await t.until(
      () =>
        !findingRow(t, /Test plan revision differs/).querySelector(
          ".cl-rv-fbody",
        ),
      "collapsed",
    );
    const tech = [...t.doc.querySelectorAll("details")].find((d) =>
      /Technical details/.test(d.textContent),
    );
    assert.ok(tech && !tech.open, "technical details are collapsed");
    assert.match(tech.textContent, /TEST_REVISION_MISMATCH/);
  } finally {
    t.close();
  }
});

test("Mark reviewed changes the status label without relying on color", async () => {
  const t = await mount();
  try {
    const row = await expand(t, /Test plan revision differs/);
    t.button(/Mark reviewed/, row).click();
    await t.until(
      () =>
        /Reviewed/.test(
          findingRow(t, /Test plan revision differs/).textContent,
        ),
      "reviewed",
    );
    assert.equal(
      t
        .button(
          /Mark needs review/,
          findingRow(t, /Test plan revision differs/),
        )
        .getAttribute("aria-pressed"),
      "true",
    );
  } finally {
    t.close();
  }
});

test("Partial coverage: unable-to-verify is counted, not treated as passing, and the link opens coverage details", async () => {
  const f = fixture();
  delete f.pages["12"];
  const t = await mount({ f });
  try {
    const summary = t.doc.querySelector('[aria-label="Assessment summary"]');
    assert.match(summary.textContent, /Unable to verify1/);
    assert.match(summary.textContent, /Partial result/);
    assert.match(summary.textContent, /not counted as passing/);
    const coverage = t.doc.querySelector("#coverage-details");
    assert.equal(coverage.open, false);
    t.button(/View coverage details/).click();
    await t.until(() => coverage.open, "coverage opened");
    assert.match(coverage.textContent, /Unable to verify: Confluence page/);
    assert.match(coverage.textContent, /Partial coverage/);
  } finally {
    t.close();
  }
});

test("No findings with partial coverage is 'incomplete', never a pass", async () => {
  const f = fixture("B");
  delete f.pages["12"];
  const t = await mount({ f });
  try {
    assert.equal(t.articles().length, 0);
    assert.match(t.text(), /Incomplete verification/);
    assert.match(
      t.text(),
      /not an approval or a confirmation that the change is safe/,
    );
    assert.doesNotMatch(t.text(), /No findings in the sources checked/);
  } finally {
    t.close();
  }
});

test("No findings with full coverage still makes no safety claim", async () => {
  const t = await mount({ f: fixture("B") });
  try {
    assert.match(t.text(), /No findings in the sources checked/);
    assert.match(
      t.text(),
      /not an approval or a confirmation that the change is safe/,
    );
    assert.doesNotMatch(t.text(), /\b(compliant|certified)\b.*\bsafe\b/i);
  } finally {
    t.close();
  }
});

test("Loading and error states: shows progress, a retryable error, and writes nothing", async () => {
  let attempt = 0;
  let release;
  const gate = new Promise((r) => (release = r));
  const f = fixture();
  const { assess } = require("../src/assessment");
  const t = await mount({
    f,
    analyzeFirst: false,
    analyze: async () => {
      attempt++;
      if (attempt === 1) {
        await gate;
        throw new Error("Jira is unavailable.");
      }
      return assess(f.api, "1");
    },
  });
  try {
    t.doc.querySelector("#analyze").click();
    await t.until(
      () => /Analyzing linked Jira issues/.test(t.text()),
      "loading state",
    );
    assert.equal(t.doc.querySelector("#analyze").disabled, true);
    release();
    await t.until(() => t.doc.querySelector('[role="alert"]'), "error");
    assert.match(
      t.doc.querySelector('[role="alert"]').textContent,
      /Jira is unavailable\. Nothing was changed in Jira/,
    );
    assert.equal(f.created.length, 0);
    t.button(/Try again/).click();
    await t.until(() => t.articles().length === 3, "retry succeeded");
    assert.equal(t.doc.querySelector('[role="alert"]'), null);
  } finally {
    t.close();
  }
});

test("Ask AI selects the finding as context and sends the finding with the question, with consent already given at analysis", async () => {
  const t = await mount();
  try {
    const row = await expand(t, /Test plan revision differs/);
    t.button(/Ask AI/, row).click();
    const select = t.doc.querySelector("#ai-assistant select");
    await t.until(
      () =>
        select.value !== "" &&
        t.doc.activeElement === t.doc.querySelector("#ai-assistant input"),
      "context selected and input focused",
    );
    assert.match(
      select.selectedOptions[0].textContent,
      /Test plan revision differs/,
    );

    const input = t.doc.querySelector("#ai-assistant input");
    const setValue = (v) => {
      const setter = Object.getOwnPropertyDescriptor(
        t.window.HTMLInputElement.prototype,
        "value",
      ).set;
      setter.call(input, v);
      input.dispatchEvent(new t.window.Event("input", { bubbles: true }));
    };
    setValue("What should I check first?");
    await t.until(() => !t.button(/^Ask$/).disabled, "ask enabled");
    t.button(/^Ask$/).click();
    await t.until(() => t.calls.some((c) => c.name === "aiAsk"), "ask sent");
    assert.equal(
      t.doc.querySelector('[role="alertdialog"]'),
      null,
      "consent was already given when the analysis started the AI step",
    );
    const sent = t.calls.find((c) => c.name === "aiAsk").payload;
    assert.equal(sent.findingId, select.value);
    assert.equal(sent.question, "What should I check first?");
    await t.until(() => /Check the plan first\./.test(t.text()), "answer");
    const result = t.doc.querySelector('[aria-label="AI-generated answer"]');
    assert.match(result.textContent, /AI-generated/);
    assert.match(result.textContent, /not a verified\s+engineering conclusion/);
    assert.match(result.textContent, /S1 · Validation plan/);

    t.button(/Explain this finding/).click();
    await t.until(() => t.calls.some((c) => c.name === "aiExplain"), "explain");
    assert.equal(
      t.calls.find((c) => c.name === "aiExplain").payload.findingId,
      select.value,
    );
    assert.equal(
      t.doc.querySelector('[role="alertdialog"]'),
      null,
      "consent asked once per session",
    );

    select.value = "";
    select.dispatchEvent(new t.window.Event("change", { bubbles: true }));
    await t.until(
      () => t.button(/Suggest extra risks/),
      "entire-change context",
    );
    setValue("Which sources are stale?");
    await t.until(() => !t.button(/^Ask$/).disabled, "ask enabled again");
    t.button(/^Ask$/).click();
    await t.until(
      () => t.calls.filter((c) => c.name === "aiAsk").length === 2,
      "second ask",
    );
    assert.equal(
      "findingId" in t.calls.filter((c) => c.name === "aiAsk")[1].payload,
      false,
    );
  } finally {
    t.close();
  }
});

test("Cancelling consent sends nothing, and AI-off disables AI without hiding findings", async () => {
  const t = await mount({ aiConsent: "pending" });
  try {
    await t.until(() => t.doc.querySelector('[role="alertdialog"]'), "consent");
    assert.ok(
      !t.calls.some((c) => c.name === "aiGaps"),
      "nothing is sent before consent",
    );
    t.button(/^Cancel$/, t.doc.querySelector('[role="alertdialog"]')).click();
    await t.until(
      () => !t.doc.querySelector('[role="alertdialog"]'),
      "dismissed",
    );
    assert.ok(
      !t.calls.some((c) => c.name === "aiGaps" || c.name === "aiRisks"),
    );
    assert.equal(t.articles().length, 3, "rule findings are unaffected");
  } finally {
    t.close();
  }
  const off = await mount({ aiStatus: { enabled: false } });
  try {
    assert.equal(off.articles().length, 3);
    assert.match(off.text(), /The AI assistant is off/);
    assert.equal(
      off.buttons(/Suggest extra risks|Explain this finding/).length,
      0,
    );
  } finally {
    off.close();
  }
});

test("Create follow-up opens a draft and writes nothing until the reviewer confirms", async () => {
  const t = await mount();
  try {
    const row = await expand(t, /Test plan revision differs/);
    t.button(/Create follow-up…/, row).click();
    await t.until(() => t.doc.querySelector("form.cl-form"), "draft form");
    assert.equal(t.f.created.length, 0, "opening the draft creates nothing");
    assert.match(t.text(), /Draft · Not created yet/);
    const form = t.doc.querySelector("form.cl-form");
    for (const s of form.querySelectorAll("select")) s.selectedIndex = 1;
    form.requestSubmit();
    await t.until(() => t.f.created.length === 1, "created after confirmation");
    await t.until(
      () =>
        /Created and linked/.test(t.doc.querySelector("#status").textContent),
      "status",
    );
    assert.equal(t.f.links.length, 1);
    assert.match(
      findingRow(t, /Test plan revision differs/).textContent,
      /Follow-up created/,
    );
  } finally {
    t.close();
  }
});
