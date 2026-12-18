const test = require("node:test"),
  assert = require("node:assert/strict");
const { fixture } = require("./fixtures");
const { assess } = require("../src/assessment");
const { prepare, createFollowup, retryLink } = require("../src/followup");
const findings = (a) => a.checks.filter((c) => c.status === "finding");
test("A, B and fresh reanalysis; duplicate links produce stable findings", async () => {
  const f = fixture();
  f.issues["1"].fields.issuelinks.push({ inwardIssue: { id: "2" } });
  const a = await assess(f.api, "1");
  assert.equal(findings(a).length, 3);
  assert.equal(a.counts.page, 2);
  f.issues["2"].fields.assignee = { accountId: "other" };
  const again = await assess(f.api, "1");
  assert.equal(findings(again).length, 2);
  assert.deepEqual(
    a.checks.map((c) => c.id).sort(),
    again.checks.map((c) => c.id).sort(),
  );
  assert.equal(findings(await assess(fixture("B").api, "1")).length, 0);
  f.issues["2"].fields.labels = ["other"];
  assert.equal(
    (await assess(f.api, "1")).checks.find((c) => c.source.id === "2").status,
    "not_applicable",
  );
});
for (const status of [401, 403, 404, 429, 503])
  test(`Partial read ${status} preserves findings and suppresses protected metadata`, async () => {
    const f = fixture(),
      read = f.api.page;
    f.api.page = (id) => {
      if (id === "11")
        throw Object.assign(new Error("SECRET TITLE"), { status });
      return read(id);
    };
    const a = await assess(f.api, "1");
    assert.equal(a.gaps.length, 1);
    assert.equal(findings(a).length, 2);
    assert.doesNotMatch(JSON.stringify(a), /SECRET TITLE|Validation plan/);
  });
test("Limits and invalid references are counted", async () => {
  const f = fixture();
  f.issues["1"].fields.issuelinks = Array.from({ length: 15 }, (_, i) => ({
    inwardIssue: { id: String(i + 2) },
  }));
  f.issues["1"].fields.issuelinks.push({});
  const a = await assess(f.api, "1");
  assert.equal(a.counts.excluded, 3);
  assert.equal(a.counts.unsupported, 1);
});
async function setup() {
  const f = fixture();
  const c = findings(await assess(f.api, "1"))[0];
  const d = await prepare(f.api, "me", "1", c.id, f.store);
  const p = {
    findingId: c.id,
    version: d.version,
    requestId: crypto.randomUUID(),
    summary: "Review",
    description: "Source evidence",
    type: "4",
    linkType: "5",
    confirm: true,
  };
  return {
    ...f,
    p,
    submit: () => createFollowup(f.api, f.store, "me", "1", p),
  };
}
test("Confirmed concurrent submissions create once and link", async () => {
  const f = await setup();
  await Promise.all([f.submit(), f.submit()]);
  assert.equal(f.created.length, 1);
  assert.equal(f.links.length, 1);
  assert.equal((await f.submit()).state, "linked");
});
test("Link failure preserves issue and retry never creates again", async () => {
  const f = await setup();
  const link = f.api.link;
  f.api.link = () => {
    throw new Error();
  };
  assert.deepEqual(await f.submit(), {
    state: "unlinked",
    key: "DEMO-3",
    path: "/browse/DEMO-3",
  });
  f.api.link = link;
  assert.equal(
    (await retryLink(f.api, f.store, "me", "1", f.p)).state,
    "linked",
  );
  assert.equal(f.created.length, 1);
});
test("Lost response stays unknown across retries", async () => {
  const f = await setup();
  let calls = 0;
  f.api.create = () => {
    calls++;
    throw new Error();
  };
  assert.equal((await f.submit()).state, "unknown");
  assert.equal((await f.submit()).state, "unknown");
  assert.equal(calls, 1);
});
test("Unconfirmed, stale or revoked requests cannot create", async () => {
  const f = await setup();
  f.p.confirm = false;
  await assert.rejects(f.submit);
  f.p.confirm = true;
  f.p.version = "old";
  await assert.rejects(f.submit);
  f.api.issue = () => {
    throw new Error("denied");
  };
  await assert.rejects(f.submit);
  assert.equal(f.created.length, 0);
});
