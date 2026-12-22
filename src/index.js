import Resolver from "@forge/resolver";
import { fetch as forgeFetch } from "@forge/api";
import { kvs } from "@forge/kvs";
import { adapter } from "./atlassian";
import { assess, readFailure, changeContext } from "./assessment";
import { prepare, createFollowup, retryLink } from "./followup";
import { inspectSeedTargets, executeSeed } from "./seeder";
import { buildEpicReport, seedDemoEpics } from "./epic-report";
import { runAi, runGaps, status as aiStatus } from "./ai";
import { validId } from "./domain";

const store = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value),
  remove: (key) => kvs.delete(key),
  reserve: (key, value) => kvs.set(key, value, { keyPolicy: "FAIL_IF_EXISTS" }),
};
const resolver = new Resolver();

async function resolveTargetIssueId(context, payload) {
  const extIssueId =
    context.extension?.issue?.id != null
      ? String(context.extension.issue.id)
      : "";
  if (validId(extIssueId)) return extIssueId;

  const requestedId =
    payload?.rootIssueId != null ? String(payload.rootIssueId) : "";
  if (!validId(requestedId)) {
    throw new Error("Open ImpactTrail from a Jira issue or select an Epic.");
  }
  const extProjectId =
    context.extension?.project?.id != null
      ? String(context.extension.project.id)
      : "";
  if (extProjectId) {
    const raw = await adapter.issue(requestedId);
    if (String(raw?.fields?.project?.id || "") !== extProjectId) {
      throw new Error("Selected Epic does not belong to this Jira project.");
    }
  }
  return requestedId;
}

function define(name, run) {
  resolver.define(name, async ({ context, payload }) => {
    if (!context.accountId)
      throw new Error("Open ImpactTrail while signed in to Jira.");
    try {
      const id = await resolveTargetIssueId(context, payload ?? {});
      return await run(context.accountId, id, payload ?? {});
    } catch (e) {
      console.error("[ImpactTrail]", name, e?.status || "ERR", e?.message || "");
      if (e.status) throw new Error(readFailure(e), { cause: e });
      throw e;
    }
  });
}

function defineGlobal(name, run) {
  resolver.define(name, async ({ context, payload }) => {
    if (!context.accountId)
      throw new Error("Sign in to Atlassian to use ImpactTrail.");
    try {
      return await run(context.accountId, context, payload ?? {});
    } catch (e) {
      console.error("[ImpactTrail]", name, e?.status || "ERR", e?.message || "");
      if (e.status) throw new Error(readFailure(e), { cause: e });
      throw e;
    }
  });
}

define("analyze", (_, id) => assess(adapter, id));
define("context", (_, id) => changeContext(adapter, id));
define("draft", (actor, id, p) =>
  prepare(adapter, actor, id, p.findingId, store, p.gap),
);
define("create", (actor, id, p) =>
  createFollowup(adapter, store, actor, id, p),
);
define("retryLink", (actor, id, p) => retryLink(adapter, store, actor, id, p));

const aiDeps = (id) => ({
  env: process.env,
  store,
  fetchFn: forgeFetch,
  assess: () => assess(adapter, id, { withEvidence: true }),
});
define("aiExplain", (_, id, p) =>
  runAi(aiDeps(id), "explain", { findingId: p.findingId }),
);
define("aiDraft", (_, id, p) =>
  runAi(aiDeps(id), "draft", { findingId: p.findingId }),
);
define("aiRisks", (_, id) => runAi(aiDeps(id), "risks"));
define("aiGaps", (_, id) => runGaps(aiDeps(id)));
define("aiAsk", (_, id, p) =>
  runAi(aiDeps(id), "ask", { question: p.question, findingId: p.findingId }),
);
defineGlobal("aiStatus", () => aiStatus({ env: process.env, store }));

defineGlobal("seedPlan", (_, _ctx, p) =>
  inspectSeedTargets(adapter, p.projectId),
);
defineGlobal("seedRun", (actor, _ctx, p) => executeSeed(adapter, actor, p));

defineGlobal("epicReport", (_, ctx, p) => {
  const ctxProjectId =
    ctx.extension?.project?.id != null ? String(ctx.extension.project.id) : "";
  return buildEpicReport(adapter, p.projectId || ctxProjectId);
});

defineGlobal("seedEpics", (actor, ctx, p) => {
  const ctxProjectId =
    ctx.extension?.project?.id != null ? String(ctx.extension.project.id) : "";
  return seedDemoEpics(adapter, actor, {
    ...p,
    projectId: p.projectId || ctxProjectId,
  });
});

export const handler = resolver.getDefinitions();
