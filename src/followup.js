const { createHash } = require("node:crypto");
const { assess } = require("./assessment");
const {
  sourcePath,
  validId,
  validKey,
  gapId,
  SOURCE_PATH,
} = require("./domain");
const isAiGap = (id) => typeof id === "string" && id.startsWith("ai:");
// An AI-suggested gap is not a rule result, so rebuild a check-shaped record
// from the gap the reviewer saw, and refuse anything that was altered.
function aiCheck(findingId, gap) {
  const quotes = Array.isArray(gap?.quotes) ? gap.quotes : [];
  if (
    !gap ||
    typeof gap.title !== "string" ||
    typeof gap.detail !== "string" ||
    gapId(gap) !== findingId
  )
    throw new Error("This AI-suggested gap changed. Run the analysis again.");
  if (
    quotes.length !== 2 ||
    quotes.some(
      (q) =>
        typeof q?.title !== "string" ||
        typeof q?.text !== "string" ||
        !SOURCE_PATH.test(String(q?.path)),
    )
  )
    throw new Error(
      "This AI-suggested gap has an invalid source. Run the analysis again.",
    );
  return {
    id: findingId,
    rule: "AI_SUGGESTED_GAP",
    status: "finding",
    severity: "review",
    explanation: gap.detail.slice(0, 500),
    action:
      typeof gap.nextStep === "string" && gap.nextStep.trim()
        ? gap.nextStep.slice(0, 300)
        : "Review the quoted sources and decide whether to act.",
    source: {
      id: "ai",
      title: quotes[1].title.slice(0, 200),
      path: quotes[1].path,
    },
    quotes: quotes.map((q) => ({
      title: q.title.slice(0, 200),
      path: q.path,
      text: q.text.slice(0, 320),
    })),
  };
}
const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const unknown = {
  state: "unknown",
  message:
    "Creation outcome is unknown or in progress. Check this project for the task before taking further action.",
};
function operationKey(actor, rootId, findingId) {
  return `followup:${digest([actor, rootId, findingId])}`;
}
async function prepare(api, actor, rootId, findingId, store, gap = undefined) {
  const a = await assess(api, rootId);
  const check = isAiGap(findingId)
    ? aiCheck(findingId, gap)
    : a.checks.find((c) => c.id === findingId && c.status === "finding");
  if (!check)
    throw new Error("Finding changed or access was lost. Re-analyze.");
  const key = operationKey(actor, rootId, findingId);
  const previous = await store.get(key);
  if (previous) return { outcome: await visible(api, previous) };
  return {
    check,
    root: a.root,
    version: digest(check),
    ...(await api.options(a.root.project)),
  };
}
async function visible(api, row) {
  if (!row.issue) return unknown;
  const item = await api.issue(row.issue);
  if (item.id !== row.issue || !validKey(item.key))
    throw new Error("Follow-up is no longer accessible.");
  return {
    state: row.state,
    key: item.key,
    path: sourcePath("jira", item.key),
  };
}
async function finishLink(api, store, key, rootId, row, issueKey) {
  const result = { key: issueKey, path: sourcePath("jira", issueKey) };
  try {
    await api.link(rootId, row.issue, row.linkType);
  } catch {
    return { ...result, state: "unlinked" };
  }
  try {
    await store.set(key, { ...row, state: "linked" });
  } catch {
    /* Jira has confirmed the link. */
  }
  return { ...result, state: "linked" };
}
async function createFollowup(api, store, actor, rootId, p) {
  if (
    p.confirm !== true ||
    !/^[0-9a-f-]{36}$/i.test(p.requestId) ||
    typeof p.summary !== "string" ||
    !p.summary.trim() ||
    p.summary.length > 255 ||
    typeof p.description !== "string" ||
    !p.description.trim() ||
    p.description.length > 6000
  )
    throw new Error(
      "Review the draft and confirm a valid summary and description.",
    );
  const draft = await prepare(api, actor, rootId, p.findingId, store, p.gap);
  if (draft.outcome) return draft.outcome;
  if (
    draft.version !== p.version ||
    !draft.types.some((t) => t.id === p.type) ||
    !draft.links.some((t) => t.id === p.linkType)
  )
    throw new Error("Evidence or project options changed. Open a fresh draft.");
  const key = operationKey(actor, rootId, p.findingId);
  try {
    await store.reserve(key, { state: "pending", requestId: p.requestId });
  } catch {
    const record = await store.get(key);
    return record ? visible(api, record) : unknown;
  }
  let issue;
  try {
    issue = await api.create(
      draft.root.project,
      p.type,
      p.summary.trim(),
      p.description.trim(),
    );
  } catch (e) {
    if ([400, 401, 403, 404, 422, 429].includes(e.status)) {
      await store.remove(key);
      throw new Error(
        "Jira rejected creation. Check permissions, required fields and issue type, then retry.",
        { cause: e },
      );
    }
    return unknown;
  }
  if (!validId(issue?.id) || !validKey(issue.key)) return unknown;
  const row = {
    state: "unlinked",
    issue: issue.id,
    linkType: p.linkType,
    requestId: p.requestId,
  };
  try {
    await store.set(key, row);
  } catch {
    return {
      state: "manual",
      key: issue.key,
      path: sourcePath("jira", issue.key),
    };
  }
  return finishLink(api, store, key, rootId, row, issue.key);
}
async function retryLink(api, store, actor, rootId, p) {
  if (p.confirm !== true) throw new Error("Confirm link repair.");
  const assessment = await assess(api, rootId);
  if (
    !isAiGap(p.findingId) &&
    !assessment.checks.some((c) => c.id === p.findingId)
  )
    throw new Error("Source is no longer verifiable.");
  const key = operationKey(actor, rootId, p.findingId),
    row = await store.get(key);
  if (!row?.issue) return unknown;
  const result = await visible(api, row);
  if (row.state === "linked") return result;
  return finishLink(api, store, key, rootId, row, result.key);
}
module.exports = { prepare, createFollowup, retryLink };
