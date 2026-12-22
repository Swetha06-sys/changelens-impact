const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { AsyncLocalStorage } = require("node:async_hooks");
const { build } = require("esbuild");
const { fixture, doc } = require("../tests/fixtures");
const { assess, changeContext } = require("../src/assessment");
const { adfText, field, values } = require("../src/domain");
const { prepare, createFollowup, retryLink } = require("../src/followup");
const { runAi, runGaps, status: aiStatus } = require("../src/ai");

// Optional AI settings for the local preview only; never printed.
const aiEnv = {};
if (fs.existsSync(".env")) {
  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m) aiEnv[m[1]] = m[2];
  }
}

const activity = new AsyncLocalStorage();
const port = Number(process.env.CHANGELENS_PREVIEW_PORT || 4173);

function traceCalls(adapter, labels) {
  for (const [method, label] of Object.entries(labels)) {
    const call = adapter[method];
    adapter[method] = async (...args) => {
      const event = { label: label(...args), state: "Started" };
      activity.getStore()?.push(event);
      try {
        const result = await call(...args);
        event.state = "Complete";
        return result;
      } catch (error) {
        event.state = "Failed";
        throw error;
      }
    };
  }
}

function buildScenario(scenario) {
  const clean = scenario === "B";
  const component = clean ? "Cabin Pressure Sensor" : "Battery Cooling Sensor";
  const currentRev = clean ? "B" : "A";
  const proposedRev = clean ? "C" : "B";
  const initialPlanRev = clean ? "C" : "A";

  const data = fixture(scenario);
  const records = new Map();

  data.issues["1"].fields.summary = clean
    ? "Update cabin pressure sensor to revision C"
    : "Replace battery cooling sensor revision A with revision B";
  data.issues["1"].fields.description = doc(
    `Component: ${component}`,
    `Current Revision: ${currentRev}`,
    `Proposed Revision: ${proposedRev}`,
    "Confluence Page ID: 11",
    "Confluence Page ID: 12",
    ...(clean
      ? []
      : [
          "Maximum coolant temperature: 85 C",
          "Sensor interface: CAN bus at 500 kbit/s",
        ]),
  );
  data.issues["1"].fields.labels = ["changelens-demo-seed"];
  data.issues["2"].fields.summary = clean
    ? "Validate cabin pressure sensor revision C"
    : "Validate battery cooling sensor interface";
  if (clean) {
    data.issues["2"].fields.assignee = {
      accountId: "elena-rostova",
      displayName: "Elena Rostova",
    };
  }
  data.pages["11"].title = clean
    ? "Cabin pressure sensor validation plan"
    : "Battery cooling sensor validation plan";
  data.pages["12"].title = clean
    ? "Cabin pressure sensor revision decision"
    : "Battery cooling sensor revision decision";

  const flags = {
    denyPage11: false,
    failNextLink: false,
  };

  function setPlanRev(rev) {
    data.pages["11"].body.atlas_doc_format.value = JSON.stringify(
      doc(
        `Artifact Type: Test Plan`,
        `Component: ${component}`,
        `Referenced Revision: ${rev}`,
        ...(clean
          ? []
          : [
              "Test limit: coolant temperature up to 70 C",
              "Interface under test: CAN bus at 250 kbit/s",
            ]),
      ),
    );
  }
  setPlanRev(initialPlanRev);

  data.store = {
    get: async (k) => records.get(k),
    set: async (k, v) => records.set(k, v),
    remove: async (k) => records.delete(k),
    reserve: async (k, v) => {
      if (records.has(k)) throw new Error("Already reserved");
      records.set(k, v);
    },
  };

  const basePage = data.api.page;
  data.api.page = async (id) => {
    if (id === "11" && flags.denyPage11) {
      throw Object.assign(new Error("Restricted Confluence page"), {
        status: 403,
      });
    }
    return basePage(id);
  };

  data.api.options = async () => ({
    types: [
      { id: "4", name: "Task" },
      { id: "7", name: "Engineering Action" },
    ],
    links: [
      { id: "5", name: "Relates", outward: "relates to" },
      { id: "6", name: "Blocks", outward: "blocks" },
    ],
  });

  data.api.create = async (project, type, summary, description) => {
    const id = String(Object.keys(data.issues).length + 1);
    return (data.issues[id] = {
      id,
      key: `DEMO-${id}`,
      fields: {
        project: { id: project, key: "DEMO" },
        issuetype: { id: type },
        summary,
        description: doc(...description.split("\n")),
        labels: ["changelens-followup"],
        assignee: null,
        issuelinks: [],
      },
    });
  };

  data.api.link = async (root, child) => {
    if (flags.failNextLink) {
      flags.failNextLink = false;
      throw Object.assign(new Error("Simulated Jira link endpoint failure"), {
        status: 503,
      });
    }
    const links = data.issues[root].fields.issuelinks;
    if (!links.some((l) => l.outwardIssue?.id === child)) {
      links.push({ outwardIssue: { id: child } });
    }
  };

  traceCalls(data.api, {
    issue: (id) => `Jira REST v3 · GET /rest/api/3/issue/DEMO-${id}`,
    page: (id) => `Confluence REST v2 · GET /wiki/api/v2/pages/${id}`,
    options: () =>
      "Jira REST v3 · GET /mypermissions + /createmeta + /issueLinkType",
    create: () => "Jira REST v3 · POST /rest/api/3/issue (follow-up)",
    link: (root, child) =>
      `Jira REST v3 · POST /rest/api/3/issueLink (DEMO-${root} → DEMO-${child})`,
  });

  traceCalls(data.store, {
    get: () => "Forge KVS · kvs.get(operationKey)",
    reserve: () => "Forge KVS · kvs.set(FAIL_IF_EXISTS)",
    set: () => "Forge KVS · kvs.set(receipt)",
    remove: () => "Forge KVS · kvs.delete(operationKey)",
  });

  function getSnapshot() {
    const rootIssue = data.issues["1"];
    const rootText = adfText(rootIssue.fields.description) || "";
    const page11Text = adfText(
      JSON.parse(data.pages["11"].body.atlas_doc_format.value),
    );
    const currentPlanRev = (
      field(page11Text, "referenced revision") || initialPlanRev
    ).toUpperCase();
    const linkedIds = (rootIssue.fields.issuelinks || [])
      .map((l) => (l.outwardIssue || l.inwardIssue)?.id)
      .filter(Boolean);

    return {
      scenario,
      root: {
        key: rootIssue.key,
        summary: rootIssue.fields.summary,
        component,
        currentRev,
        proposedRev,
      },
      issues: linkedIds
        .map((id) => data.issues[id])
        .filter(Boolean)
        .map((it) => ({
          id: it.id,
          key: it.key,
          summary: it.fields.summary,
          assigned: Boolean(it.fields.assignee?.accountId),
        })),
      pages: values(rootText, "confluence page id").map((id) => ({
        id,
        title: data.pages[id]?.title || `Page ${id}`,
        restricted: id === "11" && flags.denyPage11,
      })),
      totalIssues: Object.keys(data.issues).length,
      receiptCount: records.size,
      flags: {
        validationAssigned: Boolean(
          data.issues["2"].fields.assignee?.accountId,
        ),
        testPlanRevision: currentPlanRev,
        planSynced: currentPlanRev === proposedRev,
        denyPage11: flags.denyPage11,
        failNextLink: flags.failNextLink,
      },
    };
  }

  function mutate(command) {
    if (command === "toggleOwner") {
      const hasOwner = Boolean(data.issues["2"].fields.assignee?.accountId);
      data.issues["2"].fields.assignee = hasOwner
        ? null
        : { accountId: "marcus-vance", displayName: "Marcus Vance" };
      return hasOwner
        ? "Cleared assignee on DEMO-2 (Unassigned)"
        : "Assigned DEMO-2 to Marcus Vance";
    }
    if (command === "togglePlanRev") {
      const page11Text = adfText(
        JSON.parse(data.pages["11"].body.atlas_doc_format.value),
      );
      const cur = (
        field(page11Text, "referenced revision") || initialPlanRev
      ).toUpperCase();
      const nextRev = cur === proposedRev ? "A" : proposedRev;
      setPlanRev(nextRev);
      return `Updated Confluence Page 11 Referenced Revision → ${nextRev}`;
    }
    if (command === "toggleDenyPage") {
      flags.denyPage11 = !flags.denyPage11;
      return flags.denyPage11
        ? "Confluence Page 11 set to HTTP 403 Forbidden"
        : "Confluence Page 11 restored to HTTP 200 Accessible";
    }
    if (command === "toggleFailLink") {
      flags.failNextLink = !flags.failNextLink;
      return flags.failNextLink
        ? "Armed fault: next Jira issueLink call will fail once"
        : "Cleared Jira issueLink fault";
    }
    return "No mutation applied";
  }

  return { data, flags, getSnapshot, mutate };
}

async function main() {
  const bundle = await build({
    entryPoints: ["scripts/preview-entry.jsx"],
    bundle: true,
    jsx: "automatic",
    write: false,
    alias: { "@forge/bridge": path.resolve("scripts/preview-bridge.js") },
  });
  const template = fs.readFileSync("static/index.html", "utf8");
  const scenarios = { A: buildScenario("A"), B: buildScenario("B") };

  const server = http.createServer(async (req, res) => {
    function send(code, type, text) {
      res.writeHead(code, {
        "Content-Type": type + "; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(text);
    }
    const origin = `http://127.0.0.1:${port}`;
    if (req.headers.host !== `127.0.0.1:${port}`) {
      return send(403, "text/plain", "Local preview only.");
    }
    const url = new URL(req.url, origin);
    if (url.pathname === "/") {
      res.writeHead(302, { Location: "/A/" });
      return res.end();
    }
    const match = /^\/(A|B)\/(.*)$/.exec(url.pathname);
    if (!match) return send(404, "text/plain", "Unknown preview path.");
    const [, scenarioKey, resource] = match;
    let sim = scenarios[scenarioKey];
    const f = sim.data;

    try {
      if (req.method === "GET") {
        if (resource === "") return send(200, "text/html", template);
        if (resource === "panel.js")
          return send(200, "text/javascript", bundle.outputFiles[0].contents);
        if (resource === "panel.css")
          return send(200, "text/css", fs.readFileSync("static/panel.css"));
        if (resource === "api/state")
          return send(
            200,
            "application/json",
            JSON.stringify(sim.getSnapshot()),
          );

        if (resource === "api/inspect") {
          const target = url.searchParams.get("path") || "";
          const issueMatch = /^browse\/DEMO-(\d+)$/.exec(target);
          if (issueMatch && f.issues[issueMatch[1]]) {
            const it = f.issues[issueMatch[1]];
            return send(
              200,
              "application/json",
              JSON.stringify({
                kind: "Jira Issue",
                title: `${it.key}: ${it.fields.summary}`,
                path: `/${target}`,
                assignee:
                  it.fields.assignee?.displayName ||
                  it.fields.assignee?.accountId ||
                  "Unassigned",
                labels: it.fields.labels || [],
                body: adfText(it.fields.description)?.trim() || "",
              }),
            );
          }
          const pageMatch =
            /^wiki\/pages\/viewpage\.action\?pageId=(\d+)$/.exec(target);
          if (pageMatch && f.pages[pageMatch[1]]) {
            const pid = pageMatch[1];
            if (pid === "11" && sim.flags.denyPage11) {
              return send(
                403,
                "application/json",
                JSON.stringify({
                  message:
                    "403 Forbidden: Current user cannot access restricted Confluence Page 11.",
                }),
              );
            }
            const pg = f.pages[pid];
            return send(
              200,
              "application/json",
              JSON.stringify({
                kind: "Confluence Page",
                title: pg.title,
                path: `/${target}`,
                status: pg.status,
                labels: ["atlas_doc_format"],
                body: adfText(
                  JSON.parse(pg.body.atlas_doc_format.value),
                )?.trim(),
              }),
            );
          }
          return send(
            404,
            "application/json",
            JSON.stringify({ message: "Artifact not found." }),
          );
        }

        const issue = f.issues[/^browse\/DEMO-(\d+)$/.exec(resource)?.[1]];
        const pageId = url.searchParams.get("pageId");
        const page =
          resource === "wiki/pages/viewpage.action" &&
          /^\d+$/.test(pageId) &&
          f.pages[pageId];
        if (issue || page) {
          if (page && pageId === "11" && sim.flags.denyPage11) {
            return send(403, "text/plain", "403 Restricted Confluence page.");
          }
          const text = issue
            ? `${issue.key}: ${issue.fields.summary}\n${adfText(issue.fields.description) ?? ""}\nLabels: ${issue.fields.labels.join(", ")}\nAssignee: ${issue.fields.assignee?.accountId ?? "Unassigned"}`
            : `${page.title}\n${adfText(JSON.parse(page.body.atlas_doc_format.value))}`;
          return send(
            200,
            "text/plain",
            `ChangeLens local fixture · Scenario ${scenarioKey}\n\n${text}`,
          );
        }
      }

      if (
        req.method === "POST" &&
        req.headers.origin === origin &&
        req.headers["content-type"] === "application/json"
      ) {
        let body = "";
        for await (const part of req) {
          body += part;
          if (body.length > 32000)
            return send(
              413,
              "application/json",
              '{"message":"Draft too large"}',
            );
        }
        const p = JSON.parse(body || "{}");

        if (resource === "api/mutate") {
          if (p.command === "reset") {
            scenarios[scenarioKey] = buildScenario(scenarioKey);
            sim = scenarios[scenarioKey];
            return send(
              200,
              "application/json",
              JSON.stringify({
                note: `Reset Scenario ${scenarioKey} to initial state`,
                snapshot: sim.getSnapshot(),
              }),
            );
          }
          const note = sim.mutate(p.command);
          return send(
            200,
            "application/json",
            JSON.stringify({ note, snapshot: sim.getSnapshot() }),
          );
        }

        const actor = "preview-reviewer";
        const root = "1";
        const actions = new Map([
          ["api/analyze", () => assess(f.api, root)],
          ["api/context", () => changeContext(f.api, root)],
          [
            "api/draft",
            () => prepare(f.api, actor, root, p.findingId, f.store),
          ],
          ["api/create", () => createFollowup(f.api, f.store, actor, root, p)],
          ["api/retryLink", () => retryLink(f.api, f.store, actor, root, p)],
          ["api/aiStatus", () => aiStatus({ env: aiEnv, store: f.store })],
          ["api/aiGaps", () => runGaps(aiDeps())],
          [
            "api/aiExplain",
            () => runAi(aiDeps(), "explain", { findingId: p.findingId }),
          ],
          [
            "api/aiDraft",
            () => runAi(aiDeps(), "draft", { findingId: p.findingId }),
          ],
          ["api/aiRisks", () => runAi(aiDeps(), "risks")],
          [
            "api/aiAsk",
            () =>
              runAi(aiDeps(), "ask", {
                question: p.question,
                findingId: p.findingId,
              }),
          ],
        ]);
        const aiDeps = () => ({
          env: aiEnv,
          store: f.store,
          fetchFn: fetch,
          assess: () => assess(f.api, root, { withEvidence: true }),
        });
        if (actions.has(resource)) {
          const events = [];
          try {
            const result = await activity.run(events, actions.get(resource));
            return send(
              200,
              "application/json",
              JSON.stringify({ result, events, snapshot: sim.getSnapshot() }),
            );
          } catch (error) {
            return send(
              400,
              "application/json",
              JSON.stringify({
                message: error.message,
                events,
                snapshot: sim.getSnapshot(),
              }),
            );
          }
        }
      }
      send(404, "text/plain", "Unknown preview resource.");
    } catch (error) {
      send(400, "application/json", JSON.stringify({ message: error.message }));
    }
  });

  server.listen(port, "127.0.0.1", () =>
    console.log(`ChangeLens Studio running at http://127.0.0.1:${port}/`),
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
