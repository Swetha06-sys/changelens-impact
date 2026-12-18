const test = require("node:test");
const assert = require("node:assert/strict");
const { mount, fixture } = require("./ui-harness");
const { assess, changeContext } = require("../src/assessment");

function epicFixture() {
  const f = fixture();
  f.issues["1"].fields.issuetype = { name: "Epic", hierarchyLevel: 1 };
  f.issues["4"] = {
    id: "4",
    key: "DEMO-4",
    fields: {
      summary: "Sample 4",
      project: { id: "8", key: "DEMO" },
      issuelinks: [],
      labels: ["changelens-validation"],
      assignee: null,
    },
  };
  f.api.epicChildren = async () => ["2", "4"];
  return f;
}
const row = (t, re) => t.articles().find((a) => re.test(a.textContent));

test("Backend marks child versus page sources and counts child issues", async () => {
  const f = epicFixture();
  const a = await assess(f.api, "1");
  assert.equal(a.root.isEpic, true);
  assert.equal(a.counts.child, 2);
  const byKey = Object.fromEntries(
    a.checks.filter((c) => c.source.key).map((c) => [c.source.key, c.via]),
  );
  assert.deepEqual(byKey, { "DEMO-2": "child", "DEMO-4": "child" });
  assert.ok(a.checks.filter((c) => c.via === "page").length === 2);
  const ctx = await changeContext(f.api, "1");
  assert.equal(ctx.isEpic, true);
  assert.equal(ctx.itemCount, 2);
});

test("A plain ticket keeps the ticket wording and shows no Epic-only parts", async () => {
  const t = await mount();
  try {
    assert.match(t.text(), /Engineering change impact review/);
    assert.doesNotMatch(
      t.text(),
      /Epic impact review|Child & linked issues|Affected work item/,
    );
    assert.match(
      t.doc.querySelector("#ai-assistant select").textContent,
      /The entire change/,
    );
    assert.equal(t.doc.querySelector("#child-issues"), null);
  } finally {
    t.close();
  }
});

test("An Epic shows Epic wording, child counts, child-aware findings and a child list", async () => {
  const t = await mount({ f: epicFixture(), analyzeFirst: false });
  try {
    await t.until(() => /Epic impact review/.test(t.text()), "epic header");
    await t.until(
      () =>
        /Child & linked issues\s*2/.test(
          t.doc.querySelector('[aria-label="Change context"]')?.textContent ||
            "",
        ),
      "child count before analysis",
    );
    assert.match(t.text(), /Check this Epic, its child and linked issues/);
    await t.analyze();

    const summary = t.doc.querySelector('[aria-label="Assessment summary"]');
    assert.match(summary.textContent, /Child & linked issues analyzed2/);
    assert.match(summary.textContent, /Findings4/);

    const childRow = row(t, /Child issue: DEMO-4/);
    assert.ok(childRow, "child finding labelled with its issue key");
    t.button(/View details/, childRow).click();
    await t.until(
      () =>
        /Affected work item/.test(row(t, /Child issue: DEMO-4/).textContent),
      "expanded",
    );
    assert.match(row(t, /Child issue: DEMO-4/).textContent, /DEMO-4/);
    assert.match(
      row(t, /Child issue: DEMO-4/).textContent,
      /Create follow-up…/,
    );

    const pageRow = row(t, /Test plan revision differs/);
    t.button(/View details/, pageRow).click();
    await t.until(
      () =>
        /Affected work item/.test(
          row(t, /Test plan revision differs/).textContent,
        ),
      "page row expanded",
    );
    assert.match(
      row(t, /Test plan revision differs/).textContent,
      /None\. This finding is on a page the Epic references/,
    );

    const kids = t.doc.querySelector("#child-issues");
    assert.ok(kids && !kids.open, "child list is collapsed by default");
    assert.match(kids.textContent, /Child & linked issues \(2\)/);
    assert.match(kids.textContent, /DEMO-2/);
    assert.match(kids.textContent, /DEMO-4/);

    assert.match(
      t.doc.querySelector("#ai-assistant select").textContent,
      /The entire Epic/,
    );
    assert.match(
      t.doc.querySelector("#coverage-details").textContent,
      /Sources & coverage/,
    );
  } finally {
    t.close();
  }
});

test("An unreadable child is reported as unable to verify, never as passing", async () => {
  const f = epicFixture();
  delete f.issues["4"];
  const t = await mount({ f });
  try {
    const summary = t.doc.querySelector('[aria-label="Assessment summary"]');
    assert.match(summary.textContent, /Child & linked issues analyzed1/);
    assert.match(summary.textContent, /Unable to verify1/);
    assert.match(summary.textContent, /Partial result/);
  } finally {
    t.close();
  }
});

test("An Epic with no readable children says so honestly", async () => {
  const f = epicFixture();
  f.api.epicChildren = async () => [];
  f.issues["1"].fields.issuelinks = [];
  const t = await mount({ f });
  try {
    t.doc.querySelector("#child-issues summary").click();
    assert.match(
      t.doc.querySelector("#child-issues").textContent,
      /No readable child or linked issues were returned/,
    );
  } finally {
    t.close();
  }
});

test("An Epic whose work is linked rather than parented shows those linked items", async () => {
  const f = epicFixture();
  f.api.epicChildren = async () => [];
  const t = await mount({ f });
  try {
    const summary = t.doc.querySelector('[aria-label="Assessment summary"]');
    assert.match(summary.textContent, /Child & linked issues analyzed1/);
    const r = row(t, /Linked issue: DEMO-2/);
    assert.ok(r, "linked finding labelled as a linked issue");
    t.button(/View details/, r).click();
    await t.until(
      () =>
        /Affected work item/.test(row(t, /Linked issue: DEMO-2/).textContent),
      "expanded",
    );
    assert.doesNotMatch(
      row(t, /Linked issue: DEMO-2/).textContent,
      /None\. This finding/,
    );
    const list = t.doc.querySelector("#child-issues");
    assert.match(list.textContent, /Child & linked issues \(1\)/);
    assert.match(list.textContent, /Linked/);
  } finally {
    t.close();
  }
});
