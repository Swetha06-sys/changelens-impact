const {
  adfText,
  values,
  validId,
  sourcePath,
  evaluate,
  changeSummary,
} = require("./domain");
const CAP = 12;
function readFailure(error) {
  if ([401, 403, 404].includes(error?.status))
    return "Unavailable to the current user or no longer present.";
  if (error?.status === 429) return "Rate limited. Retry the analysis later.";
  return "Could not read the supported source. Retry or check setup and consent.";
}
function detectEpic(raw) {
  return (
    raw.fields?.issuetype?.hierarchyLevel === 1 ||
    /^epic$/i.test(raw.fields?.issuetype?.name || "") ||
    Boolean(raw.fields?.labels?.includes("changelens-epic"))
  );
}
async function assess(api, id, opts = {}) {
  const raw = await api.issue(id);
  if (raw.id !== id || !validId(raw.fields?.project?.id))
    throw new Error("Invalid issue context.");
  const isEpic = detectEpic(raw);
  const root = {
    id,
    key: raw.key,
    summary: raw.fields?.summary || raw.key,
    isEpic,
    issueType: raw.fields?.issuetype?.name || "Issue",
    path: sourcePath("jira", raw.key),
    project: raw.fields.project.id,
    projectKey: raw.fields.project.key,
    demoSeed: Boolean(raw.fields?.labels?.includes("changelens-demo-seed")),
    text: adfText(raw.fields.description),
  };
  root.change = changeSummary(root.text);
  const gaps = [],
    jobs = [],
    counts = { jira: 0, child: 0, page: 0, unsupported: 0, excluded: 0 };
  function schedule(kind, ids) {
    const unique = [...new Set(ids)];
    counts.excluded += Math.max(0, unique.length - CAP);
    for (const id of unique.slice(0, CAP)) jobs.push({ kind, id });
  }
  if (!Array.isArray(raw.fields.issuelinks))
    gaps.push("Jira issue links were not returned.");
  const linked = (raw.fields.issuelinks ?? []).map(
    (l) => (l.inwardIssue ?? l.outwardIssue)?.id,
  );
  let childIds = [];
  if (isEpic && typeof api.epicChildren === "function") {
    try {
      childIds = await api.epicChildren(id);
    } catch (e) {
      gaps.push(`Epic child work items: ${readFailure(e)}`);
    }
  }
  counts.unsupported += linked.filter((id) => !validId(id)).length;
  const childSet = new Set(childIds.filter(validId));
  schedule("jira", [...linked.filter(validId), ...childIds.filter(validId)]);
  if (root.text === null)
    gaps.push(
      "Change description unreadable or too large; page references could not be enumerated.",
    );
  const pageIds = values(root.text, "confluence page id");
  counts.unsupported += pageIds.filter((id) => !validId(id)).length;
  schedule("page", pageIds.filter(validId));
  const checks = [];
  const evidence = [];
  async function worker() {
    while (jobs.length) {
      const { kind, id } = jobs.shift();
      try {
        let source;
        if (kind === "jira") {
          const item = await api.issue(id);
          if (item.id !== id) throw new Error();
          const f = item.fields;
          const roles = ["validation", "requirement", "decision"].filter((r) =>
            f.labels?.includes(`changelens-${r}`),
          );
          const role =
            !Array.isArray(f.labels) || roles.length > 1
              ? "ambiguous"
              : (roles[0] ?? "other");
          source = {
            kind,
            id,
            key: item.key,
            path: sourcePath(kind, item.key),
            title: `${item.key}: ${f.summary}`,
            role,
            text: adfText(f.description),
            owner: f.assignee,
          };
        } else {
          const page = await api.page(id);
          if (page.id !== id || page.status !== "current") throw new Error();
          const body = page.body?.atlas_doc_format?.value;
          source = {
            kind,
            id,
            path: sourcePath(kind, id),
            title: page.title,
            text:
              typeof body === "string" && body.length <= 160000
                ? adfText(JSON.parse(body))
                : null,
          };
        }
        const check = evaluate(root, source);
        check.via =
          kind === "page" ? "page" : childSet.has(id) ? "child" : "linked";
        if (kind === "jira") check.source.key = source.key;
        if (opts.withEvidence) {
          evidence.push({
            kind: source.kind === "page" ? "confluence" : "jira",
            title: source.title,
            path: source.path,
            role: source.role || "page",
            excerpt: (source.text || "").slice(0, 1200),
            rule: check.rule,
            status: check.status,
            explanation: check.explanation,
            checkId: check.id,
            owner:
              source.role === "validation"
                ? source.owner === null
                  ? "unassigned"
                  : source.owner?.accountId
                    ? "assigned"
                    : "unknown"
                : undefined,
          });
        }
        if (source.role === "validation" && check.status === "passed") {
          check.validationOwner =
            source.owner.displayName || "Assigned (name unavailable)";
        }
        checks.push(check);
        counts[kind]++;
        if (check.via === "child") counts.child++;
      } catch (e) {
        gaps.push(
          `${kind === "page" ? "Confluence page" : "Linked issue"}: ${readFailure(e)}`,
        );
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  checks.sort(
    (a, b) =>
      a.severity.localeCompare(b.severity) ||
      a.source.title.localeCompare(b.source.title) ||
      a.id.localeCompare(b.id),
  );
  const { text, ...publicRoot } = root;
  let evidenceList;
  if (opts.withEvidence) {
    evidence.sort((a, b) => a.title.localeCompare(b.title));
    evidenceList = [
      {
        kind: "root",
        title: `${root.key}: ${root.summary}`,
        path: root.path,
        role: root.isEpic ? "epic" : "change",
        excerpt: (text || "").slice(0, 1500),
      },
      ...evidence,
    ].map((e, i) => ({ ref: `S${i}`, ...e }));
  }
  return {
    root: publicRoot,
    checks,
    gaps: gaps.sort(),
    counts,
    cap: CAP,
    analyzedAt: new Date().toISOString(),
    ...(evidenceList ? { evidence: evidenceList } : {}),
  };
}
async function changeContext(api, id) {
  const raw = await api.issue(id);
  if (raw.id !== id) throw new Error("Invalid issue context.");
  const isEpic = detectEpic(raw);
  let itemCount = null;
  if (isEpic) {
    try {
      const kids =
        typeof api.epicChildren === "function"
          ? await api.epicChildren(id)
          : [];
      const linked = (raw.fields?.issuelinks ?? []).map(
        (l) => (l.inwardIssue ?? l.outwardIssue)?.id,
      );
      itemCount = new Set([...kids, ...linked].filter(validId)).size;
    } catch {
      itemCount = null;
    }
  }
  return {
    key: raw.key,
    isEpic,
    issueType: raw.fields?.issuetype?.name || "Issue",
    itemCount,
    change: changeSummary(adfText(raw.fields?.description)),
  };
}
module.exports = { assess, readFailure, changeContext };
