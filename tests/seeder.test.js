const test = require("node:test");
const assert = require("node:assert/strict");
const { inspectSeedTargets, executeSeed } = require("../src/seeder");

function mockSeedApi(existing = []) {
  let pageSeq = 100;
  let issueSeq = 10;
  const links = [];
  const createdIssues = [];
  const createdPages = [];
  return {
    links,
    createdIssues,
    createdPages,
    api: {
      projects: async () => [{ id: "8", key: "DEMO", name: "Demo Hardware" }],
      spaces: async () => [
        { id: "21", key: "ENG", name: "Engineering", type: "global" },
      ],
      options: async () => ({
        types: [{ id: "4", name: "Task" }],
        links: [{ id: "5", name: "Relates", outward: "relates to" }],
      }),
      existingSeeds: async () => existing,
      createPage: async (spaceId, title, lines) => {
        const id = String(++pageSeq);
        createdPages.push({ id, spaceId, title, lines });
        return { id };
      },
      createSeedIssue: async (spec) => {
        const n = ++issueSeq;
        const item = { id: String(n), key: `DEMO-${n}`, spec };
        createdIssues.push(item);
        return item;
      },
      link: async (root, child, type) => {
        links.push([root, child, type]);
      },
    },
  };
}

test("Seeder dry-run plan lists 8 fictional items and detects existing seeds", async () => {
  const { api } = mockSeedApi([{ key: "DEMO-9", summary: "Prior demo" }]);
  const plan = await inspectSeedTargets(api);
  assert.equal(plan.plan.length, 8);
  assert.equal(plan.scenarios.length, 8);
  assert.equal(plan.existing.length, 1);
  await assert.rejects(() =>
    executeSeed(api, "actor-1", {
      confirm: true,
      projectId: "8",
      spaceId: "21",
      typeId: "4",
      linkTypeId: "5",
      allowDuplicate: false,
    }),
  );
});

test("Seeder creates Technical Engineering Pack (T1, T2, T3, T4) with rich technical notes", async () => {
  const mock = mockSeedApi();
  const res = await executeSeed(mock.api, "actor-1", {
    confirm: true,
    projectId: "8",
    spaceId: "21",
    typeId: "4",
    linkTypeId: "5",
    scenarios: ["T1", "T2", "T3", "T4"],
  });
  assert.equal(res.ok, true);
  assert.equal(res.rootList.length, 4);
  assert.equal(res.created.length, 16);
  assert.ok(
    mock.createdPages[0].lines.includes("Referenced Revision: HMACSHA256"),
  );
  assert.ok(
    mock.createdIssues[1].spec.lines.includes("Proposed Revision: ED25519"),
  );
});

test("Seeder creates Scenarios A & B with confirmation and reports partial failures cleanly", async () => {
  const mock = mockSeedApi();
  const res = await executeSeed(mock.api, "actor-1", {
    confirm: true,
    projectId: "8",
    spaceId: "21",
    typeId: "4",
    linkTypeId: "5",
  });
  assert.equal(res.ok, true);
  assert.equal(res.created.length, 8);
  assert.equal(mock.createdPages.length, 4);
  assert.equal(mock.createdIssues.length, 4);
  assert.equal(mock.links.length, 2);
  assert.equal(mock.createdIssues[0].spec.assigneeId, null);
  assert.equal(mock.createdIssues[2].spec.assigneeId, "actor-1");

  const broken = mockSeedApi();
  broken.api.link = async () => {
    throw new Error("Link service unavailable");
  };
  const partial = await executeSeed(broken.api, "actor-1", {
    confirm: true,
    projectId: "8",
    spaceId: "21",
    typeId: "4",
    linkTypeId: "5",
  });
  assert.equal(partial.ok, false);
  assert.equal(partial.created.length, 4);
  assert.match(partial.repair, /Partial failure after creating 4 item/);
});
