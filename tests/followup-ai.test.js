const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./fixtures");
const { prepare, createFollowup } = require("../src/followup");
const { gapId } = require("../src/domain");

function aGap() {
  const gap = {
    title: "Test limit is below the new maximum temperature",
    detail: "The plan only tests to 70 C but the change allows 85 C.",
    nextStep: "Extend the thermal test range to cover 85 C.",
    quotes: [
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
    ],
  };
  return { ...gap, findingId: gapId(gap) };
}
const payload = (gap, d, extra = {}) => ({
  findingId: gap.findingId,
  gap,
  requestId: "11111111-1111-4111-8111-111111111111",
  version: d.version,
  summary: "Extend the thermal test range",
  description: "Draft reviewed by a person.",
  type: d.types[0].id,
  linkType: d.links[0].id,
  confirm: true,
  ...extra,
});

test("An AI-suggested gap opens a draft without creating anything", async () => {
  const f = fixture();
  const gap = aGap();
  const d = await prepare(f.api, "me", "1", gap.findingId, f.store, gap);
  assert.match(d.check.explanation, /70 C but the change allows 85 C/);
  assert.equal(d.check.rule, "AI_SUGGESTED_GAP");
  assert.equal(d.check.source.path, "/wiki/pages/viewpage.action?pageId=11");
  assert.equal(f.created.length, 0);
});

test("Confirming creates and links one issue, and a second confirmation is not duplicated", async () => {
  const f = fixture();
  const gap = aGap();
  const d = await prepare(f.api, "me", "1", gap.findingId, f.store, gap);
  const row = await createFollowup(f.api, f.store, "me", "1", payload(gap, d));
  assert.equal(row.state, "linked");
  assert.equal(f.created.length, 1);
  assert.equal(f.links.length, 1);
  const again = await prepare(f.api, "me", "1", gap.findingId, f.store, gap);
  assert.ok(
    again.outcome,
    "an existing follow-up is shown instead of a new draft",
  );
  assert.equal(f.created.length, 1);
});

test("A gap whose text was altered, or with a foreign source path, is refused", async () => {
  const f = fixture();
  const gap = aGap();
  await assert.rejects(
    () =>
      prepare(f.api, "me", "1", gap.findingId, f.store, {
        ...gap,
        title: "Something else",
      }),
    /changed/,
  );
  const bad = {
    ...gap,
    quotes: [
      { ...gap.quotes[0], path: "https://evil.example/x" },
      gap.quotes[1],
    ],
  };
  bad.findingId = gapId(bad);
  await assert.rejects(
    () => prepare(f.api, "me", "1", bad.findingId, f.store, bad),
    /invalid source/,
  );
  await assert.rejects(
    () => prepare(f.api, "me", "1", gap.findingId, f.store, undefined),
    /changed/,
  );
  assert.equal(f.created.length, 0);
});

test("Creation still needs explicit confirmation for an AI-suggested gap", async () => {
  const f = fixture();
  const gap = aGap();
  const d = await prepare(f.api, "me", "1", gap.findingId, f.store, gap);
  await assert.rejects(
    () =>
      createFollowup(
        f.api,
        f.store,
        "me",
        "1",
        payload(gap, d, { confirm: false }),
      ),
    /confirm/i,
  );
  assert.equal(f.created.length, 0);
});
