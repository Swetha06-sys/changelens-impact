// Test-only adapter. Nothing in src/ or ui/ imports this file.
const doc = (...lines) => ({
  version: 1,
  type: "doc",
  content: lines.map((text) => ({
    type: "paragraph",
    content: [{ type: "text", text }],
  })),
});
function fixture(scenario = "A") {
  const clean = scenario === "B",
    component = clean ? "Cabin Pressure Sensor" : "Battery Cooling Sensor";
  const proposed = clean ? "C" : "B",
    recorded = clean ? "C" : "A";
  const item = (id, fields) => ({
    id,
    key: `DEMO-${id}`,
    fields: {
      summary: `Sample ${id}`,
      project: { id: "8", key: "DEMO" },
      issuelinks: [],
      labels: [],
      ...fields,
    },
  });
  const issues = {
    1: item("1", {
      description: doc(
        `Component: ${component}`,
        `Proposed Revision: ${proposed}`,
        "Confluence Page ID: 11",
        "Confluence Page ID: 12",
      ),
      issuelinks: [{ outwardIssue: { id: "2" } }],
    }),
    2: item("2", {
      labels: ["changelens-validation"],
      assignee: clean ? { accountId: "fictional" } : null,
    }),
  };
  const page = (id, title, ...lines) => ({
    id,
    title,
    status: "current",
    body: {
      atlas_doc_format: {
        value: JSON.stringify(doc(`Component: ${component}`, ...lines)),
      },
    },
  });
  const pages = {
    11: page(
      "11",
      "Validation plan",
      "Artifact Type: Test Plan",
      `Referenced Revision: ${recorded}`,
    ),
    12: page(
      "12",
      "Decision",
      "Artifact Type: Decision",
      "Decision Status: Approved",
      `Approved Revision: ${recorded}`,
    ),
  };
  const records = new Map(),
    created = [],
    links = [];
  const api = {
    issue: async (id) => structuredClone(issues[id]),
    page: async (id) => structuredClone(pages[id]),
    options: async () => ({
      types: [{ id: "4", name: "Task" }],
      links: [{ id: "5", name: "Relates" }],
    }),
    async create(...args) {
      created.push(args);
      return (issues["3"] = item("3", {}));
    },
    async link(...args) {
      links.push(args);
    },
  };
  const store = {
    get: async (k) => records.get(k),
    set: async (k, v) => records.set(k, v),
    remove: async (k) => records.delete(k),
    reserve: async (k, v) => {
      if (records.has(k)) throw new Error("Already reserved");
      records.set(k, v);
    },
  };
  return { api, store, issues, pages, created, links };
}
module.exports = { doc, fixture };
