const test = require("node:test");
const assert = require("node:assert/strict");
const { doc } = require("./fixtures");
const { assess } = require("../src/assessment");
const { buildEpicReport, seedDemoEpics } = require("../src/epic-report");

test("Epic rollup automatically includes child tickets alongside direct links and Confluence pages", async () => {
  const issues = {
    10: {
      id: "10",
      key: "DEMO-10",
      fields: {
        summary: "EV Fast-Charge Epic",
        issuetype: { name: "Epic", hierarchyLevel: 1 },
        project: { id: "8", key: "DEMO" },
        labels: ["changelens-epic"],
        issuelinks: [],
        description: doc(
          "Component: 800V Fast-Charge Thermal Controller",
          "Current Revision: THERMALV1",
          "Proposed Revision: THERMALV2",
          "Confluence Page ID: 51",
        ),
      },
    },
    11: {
      id: "11",
      key: "DEMO-11",
      fields: {
        summary: "Cold-soak HIL validation",
        project: { id: "8", key: "DEMO" },
        labels: ["changelens-validation"],
        assignee: null,
        issuelinks: [],
        description: doc("Validation item"),
      },
    },
  };
  const pages = {
    51: {
      id: "51",
      title: "Thermal Bench Plan",
      status: "current",
      body: {
        atlas_doc_format: {
          value: JSON.stringify(
            doc(
              "Artifact Type: Test Plan",
              "Component: 800V Fast-Charge Thermal Controller",
              "Referenced Revision: THERMALV1",
            ),
          ),
        },
      },
    },
  };

  const api = {
    issue: async (id) => structuredClone(issues[id]),
    page: async (id) => structuredClone(pages[id]),
    epicChildren: async (epicId) => (epicId === "10" ? ["11"] : []),
  };

  const res = await assess(api, "10");
  assert.equal(res.root.isEpic, true);
  assert.equal(res.counts.jira, 1);
  assert.equal(res.counts.page, 1);
  assert.equal(res.checks.filter((c) => c.status === "finding").length, 2);
});

test("seedDemoEpics creates 3 end-to-end Epics (15 items) and buildEpicReport summarizes readiness", async () => {
  const issues = {};
  const pages = {};
  const parentMap = new Map();
  let issueSeq = 20;
  let pageSeq = 200;

  const api = {
    projects: async () => [
      { id: "8", key: "DEMO", name: "Automotive Hardware" },
    ],
    spaces: async () => [
      { id: "21", key: "SOFT", name: "Software development", type: "global" },
    ],
    options: async () => ({
      types: [
        { id: "1", name: "Epic", hierarchyLevel: 1 },
        { id: "4", name: "Task", hierarchyLevel: 0 },
      ],
      links: [{ id: "5", name: "Relates", outward: "relates to" }],
    }),
    createPage: async (_spaceId, title, lines) => {
      const id = String(++pageSeq);
      pages[id] = {
        id,
        title,
        status: "current",
        body: {
          atlas_doc_format: { value: JSON.stringify(doc(...lines)) },
        },
      };
      return { id };
    },
    createSeedIssue: async (spec) => {
      const id = String(++issueSeq);
      const key = `DEMO-${id}`;
      issues[id] = {
        id,
        key,
        fields: {
          summary: spec.summary,
          issuetype: {
            id: spec.type,
            name: spec.type === "1" ? "Epic" : "Task",
            hierarchyLevel: spec.type === "1" ? 1 : 0,
          },
          project: { id: "8", key: "DEMO" },
          labels: spec.labels || [],
          assignee: spec.assigneeId ? { accountId: spec.assigneeId } : null,
          issuelinks: [],
          description: doc(...spec.lines),
        },
      };
      if (spec.parentId) {
        const arr = parentMap.get(spec.parentId) || [];
        arr.push(id);
        parentMap.set(spec.parentId, arr);
      }
      return { id, key };
    },
    link: async (root, child) => {
      issues[root].fields.issuelinks.push({ outwardIssue: { id: child } });
    },
    projectEpics: async () =>
      Object.values(issues)
        .filter((it) => it.fields.labels.includes("changelens-epic"))
        .map((it) => ({
          id: it.id,
          key: it.key,
          summary: it.fields.summary,
          issueType: it.fields.issuetype.name,
        })),
    epicChildren: async (epicId) => parentMap.get(epicId) || [],
    issue: async (id) => structuredClone(issues[id]),
    page: async (id) => structuredClone(pages[id]),
  };

  const seeded = await seedDemoEpics(api, "actor-1", {
    projectId: "8",
    spaceId: "21",
    epicCodes: ["C1", "C3", "C5"],
    confirm: true,
  });
  assert.equal(seeded.ok, true);
  assert.equal(seeded.usedNativeEpicType, true);
  assert.equal(seeded.epics.length, 3);
  assert.equal(seeded.created.length, 16);

  const report = await buildEpicReport(api, "8");
  assert.equal(report.summary.totalEpics, 3);
  assert.equal(report.summary.epicsWithFindings, 2);
  assert.equal(report.summary.epicsAligned, 1);
  assert.equal(report.summary.totalFindings, 5);
});
