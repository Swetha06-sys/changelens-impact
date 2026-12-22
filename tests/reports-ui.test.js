const test = require("node:test");
const assert = require("node:assert/strict");
const { mount, fixture } = require("./ui-harness");
const { assess } = require("../src/assessment");

async function epicRow(f, id, extra = {}) {
  const assessment = await assess(f.api, "1");
  const checks = assessment.checks;
  const findings = checks.filter((c) => c.status === "finding").length;
  const unresolved =
    checks.filter((c) => c.status === "unable_to_verify").length +
    assessment.gaps.length;
  return {
    id,
    key: "DEMO-" + id,
    issueType: "Epic",
    summary: `Epic ${id} summary`,
    path: "/browse/DEMO-" + id,
    component: assessment.root.change.component || "Component",
    currentRev: "A",
    proposedRev: "B",
    readinessState: findings
      ? "needs_review"
      : unresolved
        ? "partial"
        : "aligned",
    findingsCount: findings,
    alignedCount: checks.filter((c) => c.status === "passed").length,
    unresolvedCount: unresolved,
    jiraCount: assessment.counts.jira,
    pageCount: assessment.counts.page,
    assessment,
    ...extra,
  };
}

async function reportFor() {
  const a = fixture();
  const b = fixture("B");
  const partial = fixture("B");
  delete partial.pages["12"];
  const epics = [
    await epicRow(a, "1"),
    await epicRow(b, "21"),
    await epicRow(partial, "22"),
  ];
  return {
    a,
    report: {
      summary: {
        totalEpics: 3,
        epicsWithFindings: 1,
        epicsAligned: 1,
        totalFindings: 3,
        totalArtifactsScanned: 9,
      },
      selectedProject: { id: "8", key: "DEMO", name: "Demo" },
      projects: [{ id: "8", key: "DEMO", name: "Demo" }],
      spaces: [{ id: "s1", key: "SP", name: "Space" }],
      catalog: [],
      epicCap: 10,
      epics,
    },
  };
}

async function mountReport(opts = {}) {
  const { a, report } = await reportFor();
  const t = await mount({
    f: a,
    module: "changelens-epic-report",
    analyzeFirst: false,
    invokes: { epicReport: async () => opts.report ?? report, ...opts.invokes },
  });
  await t.until(
    () =>
      t.doc.querySelector('[aria-label="Portfolio summary"]') ||
      t.doc.querySelector('[role="alert"]'),
    "report",
  );
  return t;
}
const epic = (t, key) =>
  t
    .articles()
    .find((x) => new RegExp(key).test(x.textContent) && x.querySelector("h3"));

test("Epic report shows the shared header, a portfolio summary and a partial warning", async () => {
  const t = await mountReport();
  try {
    assert.match(t.text(), /Epic impact report\./);
    const s = t.doc.querySelector('[aria-label="Portfolio summary"]');
    assert.match(s.textContent, /Epics tracked3/);
    assert.match(s.textContent, /Need review1/);
    assert.match(s.textContent, /Aligned1/);
    assert.match(s.textContent, /Partial1/);
    assert.match(s.textContent, /Partial result/);
    assert.match(s.textContent, /not counted as passing/);
    for (const a of t.articles()) {
      assert.doesNotMatch(
        a.textContent,
        /TEST_REVISION_MISMATCH|DECISION_REVIEW|VALIDATION_OWNER_MISSING/,
        "rule IDs are not shown to ordinary users",
      );
    }
  } finally {
    t.close();
  }
});

test("Epic rows expand with a release brief, collapsed findings and evidence on demand", async () => {
  const t = await mountReport();
  try {
    const first = epic(t, "DEMO-1(?!\\d)");
    const toggle = t.button(/Hide details/, first);
    assert.ok(toggle, "first Epic starts expanded");
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    assert.ok(t.doc.getElementById(toggle.getAttribute("aria-controls")));
    assert.match(first.textContent, /What changed/);
    assert.match(first.textContent, /Findings to review \(3\)/);
    assert.match(first.textContent, /Child & linked issues \(/);
    assert.match(first.textContent, /Confluence test plans & decisions \(/);
    assert.equal(
      first.querySelector(".cl-rv-fbody .cl-rv-fbody"),
      null,
      "finding details collapsed",
    );

    const finding = [...first.querySelectorAll("article")].find((x) =>
      /Test plan revision differs/.test(x.textContent),
    );
    t.button(/View details/, finding).click();
    await t.until(
      () =>
        /Revision in the test plan/.test(epic(t, "DEMO-1(?!\\d)").textContent),
      "evidence",
    );
    assert.match(epic(t, "DEMO-1(?!\\d)").textContent, /Why it was flagged/);
    assert.match(epic(t, "DEMO-1(?!\\d)").textContent, /Suggested next step/);

    t.button(/Hide details/, epic(t, "DEMO-1(?!\\d)")).click();
    await t.until(
      () => !epic(t, "DEMO-1(?!\\d)").querySelector(".cl-rv-fbody"),
      "collapsed",
    );
  } finally {
    t.close();
  }
});

test("Filters narrow the Epic list and report their pressed state", async () => {
  const t = await mountReport();
  try {
    t.button(/^Aligned \(1\)/).click();
    await t.until(
      () =>
        t.doc.querySelectorAll(
          "section[aria-label='Epics'] > .cl-findings-list > article",
        ).length === 1,
      "filtered",
    );
    assert.equal(
      t.button(/^Aligned \(1\)/).getAttribute("aria-pressed"),
      "true",
    );
    assert.match(t.text(), /Epic 21 summary/);
    assert.doesNotMatch(t.text(), /Epic 1 summary/);
    t.button(/^Partial \(1\)/).click();
    await t.until(() => /Epic 22 summary/.test(t.text()), "partial");
    t.button(/^All \(3\)/).click();
    await t.until(() => /Epic 1 summary/.test(t.text()), "all");
  } finally {
    t.close();
  }
});

test("An aligned Epic says no findings without claiming it is safe", async () => {
  const t = await mountReport();
  try {
    const row = epic(t, "DEMO-21");
    t.button(/View details/, row).click();
    await t.until(
      () =>
        /No findings in the sources checked/.test(
          epic(t, "DEMO-21").textContent,
        ),
      "aligned state",
    );
    assert.match(
      epic(t, "DEMO-21").textContent,
      /not an approval or a confirmation that it is safe/,
    );
  } finally {
    t.close();
  }
});

test("A partial Epic reports incomplete verification, never a pass", async () => {
  const t = await mountReport();
  try {
    t.button(/View details/, epic(t, "DEMO-22")).click();
    await t.until(
      () => /Incomplete evidence/.test(epic(t, "DEMO-22").textContent),
      "incomplete",
    );
    assert.match(
      epic(t, "DEMO-22").textContent,
      /Unverified items are not counted as passing/,
    );
    assert.match(epic(t, "DEMO-22").textContent, /Incomplete verification/);
  } finally {
    t.close();
  }
});

test("Create follow-up opens a draft and writes nothing until the reviewer confirms", async () => {
  const t = await mountReport();
  try {
    const first = epic(t, "DEMO-1(?!\\d)");
    const finding = [...first.querySelectorAll("article")].find((x) =>
      /Test plan revision differs/.test(x.textContent),
    );
    t.button(/View details/, finding).click();
    await t.until(() => t.button(/Create follow-up…/), "action");
    t.button(/Create follow-up…/).click();
    await t.until(() => t.doc.querySelector("form.cl-form"), "draft form");
    assert.equal(t.f.created.length, 0, "opening the draft creates nothing");
    assert.match(t.text(), /Draft · Not created yet/);
    const form = t.doc.querySelector("form.cl-form");
    for (const s of form.querySelectorAll("select")) s.selectedIndex = 1;
    form.requestSubmit();
    await t.until(() => t.f.created.length === 1, "created after confirmation");
    await t.until(() => /Created and linked/.test(t.text()), "outcome");
    assert.equal(t.f.links.length, 1);
  } finally {
    t.close();
  }
});

test("A failed load shows a retryable error and nothing else", async () => {
  let n = 0;
  const { report } = await reportFor();
  const t = await mountReport({
    invokes: {
      epicReport: async () => {
        n++;
        if (n === 1) throw new Error("Jira is unavailable.");
        return report;
      },
    },
  });
  try {
    assert.match(
      t.doc.querySelector('[role="alert"]').textContent,
      /Jira is unavailable/,
    );
    t.button(/Try again/).click();
    await t.until(
      () => t.doc.querySelector('[aria-label="Portfolio summary"]'),
      "retry",
    );
    assert.equal(t.doc.querySelector('[role="alert"]'), null);
  } finally {
    t.close();
  }
});

test("With no Epics the page offers demo Epics and creates them only after confirmation", async () => {
  const { report } = await reportFor();
  const empty = {
    ...report,
    epics: [],
    summary: {
      ...report.summary,
      totalEpics: 0,
      epicsWithFindings: 0,
      epicsAligned: 0,
      totalFindings: 0,
      totalArtifactsScanned: 0,
    },
    catalog: [
      {
        code: "C1",
        badge: "DEMO",
        title: "Demo Epic",
        pitch: "Pitch",
        expected: "Expected",
      },
    ],
  };
  const t = await mountReport({
    report: empty,
    invokes: {
      seedEpics: async () => ({
        ok: true,
        epics: [{}],
        created: [1, 2],
        epicTypeName: "Epic",
      }),
    },
  });
  try {
    await t.until(() => t.button(/Confirm & Create/), "seeder");
    assert.ok(
      !t.calls.some((c) => c.name === "seedEpics"),
      "nothing created yet",
    );
    t.button(/Confirm & Create/).click();
    await t.until(() => t.calls.some((c) => c.name === "seedEpics"), "seeded");
    await t.until(
      () => /AI assistant is ready on these demo Epics/.test(t.text()),
      "notice",
    );
    assert.match(t.text(), /ImpactTrail button next to Create/);
  } finally {
    t.close();
  }
});

test("Demo setup uses the shared header and creates items only after Confirm & Create", async () => {
  const t = await mount({
    module: "changelens-setup",
    analyzeFirst: false,
    invokes: {
      seedPlan: async () => ({
        selectedProjectId: "8",
        projects: [{ id: "8", key: "DEMO", name: "Demo" }],
        spaces: [{ id: "s1", key: "SP", name: "Space" }],
        types: [{ id: "4", name: "Task" }],
        links: [{ id: "5", name: "Relates" }],
        existing: [],
        scenarios: [
          {
            code: "T1",
            badge: "DEMO",
            title: "Scenario one",
            pitch: "Pitch",
            expected: "Expected",
            items: [{ kind: "Jira", title: "Item", detail: "Detail" }],
          },
        ],
      }),
      seedRun: async () => ({
        ok: true,
        created: [1, 2, 3, 4],
        rootList: [
          {
            code: "T1",
            key: "DEMO-9",
            title: "Scenario one",
            expected: "Expected",
            path: "/browse/DEMO-9",
          },
        ],
      }),
    },
  });
  try {
    await t.until(() => t.button(/Confirm & Create/), "wizard");
    assert.match(t.text(), /Demo setup\./);
    assert.match(
      t.text(),
      /Nothing is created until you click Confirm & Create/,
    );
    assert.ok(!t.calls.some((c) => c.name === "seedRun"));
    t.button(/Confirm & Create/).click();
    await t.until(() => t.calls.some((c) => c.name === "seedRun"), "created");
    await t.until(
      () => /AI assistant is ready on these items/.test(t.text()),
      "pointer",
    );
    assert.match(t.text(), /ImpactTrail button next to Create/);
    assert.match(t.text(), /Open DEMO-9 in Jira/);
  } finally {
    t.close();
  }
});
