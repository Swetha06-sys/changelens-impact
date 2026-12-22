// Only inspect whole documents in the supported subset. A partial parse could
// hide a second, conflicting revision later in the same document.
const { createHash } = require("node:crypto");
const MAX_TEXT = 32000;
const blocks = new Set([
  "doc",
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
]);
function adfText(doc) {
  if (doc?.type !== "doc" || doc.version !== 1) return null;
  let text = "",
    nodes = 0;
  function visit(node, depth) {
    if (!node || depth > 24 || ++nodes > 5000) return false;
    if (node.type === "text" && typeof node.text === "string")
      text += node.text;
    else if (node.type === "hardBreak") text += "\n";
    else if (blocks.has(node.type)) {
      if (!Array.isArray(node.content ?? [])) return false;
      for (const child of node.content ?? [])
        if (!visit(child, depth + 1)) return false;
      text += "\n";
    } else return false;
    return text.length <= MAX_TEXT;
  }
  return visit(doc, 0) ? text : null;
}
function values(text, name) {
  const found = [];
  for (const line of (text ?? "").split("\n")) {
    const colon = line.indexOf(":");
    if (colon >= 0 && line.slice(0, colon).trim().toLowerCase() === name)
      found.push(line.slice(colon + 1).trim());
  }
  return found;
}
function field(text, name) {
  const entries = values(text, name);
  return entries.length === 1 && entries[0].length <= 180
    ? entries[0].toLowerCase()
    : "";
}
const validId = (id) => typeof id === "string" && /^[1-9]\d{0,18}$/.test(id);
const validKey = (key) =>
  typeof key === "string" && /^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(key);
function sourcePath(kind, value) {
  if (kind === "jira" && validKey(value)) return `/browse/${value}`;
  if (kind === "page" && validId(value))
    return `/wiki/pages/viewpage.action?pageId=${value}`;
  throw new Error("Unsupported source reference.");
}
function revision(text, name) {
  const v = field(text, name);
  return /^[a-z0-9]+$/.test(v) ? v.toUpperCase() : "";
}
function evaluate(root, source) {
  const { text } = source;
  const result = (
    rule,
    status,
    explanation,
    action = "",
    severity = "review",
  ) => ({
    id: `${root.id}:${rule}:${source.kind}:${source.id}`,
    rule,
    status,
    explanation,
    action,
    severity,
    source: { id: source.id, title: source.title, path: source.path },
  });
  if (source.role === "validation") {
    const rule = "VALIDATION_OWNER_MISSING";
    if (source.owner === null)
      return {
        ...result(
          rule,
          "finding",
          "The linked validation issue has no assignee.",
          "Assign a validation owner or document why ownership is unnecessary.",
          "attention",
        ),
        facts: [{ label: "Assignee", value: "Unassigned" }],
      };
    if (!source.owner?.accountId)
      return result(
        rule,
        "unable_to_verify",
        "The assignee field was unavailable.",
      );
    return result(
      rule,
      "passed",
      "The linked validation issue has an assignee.",
    );
  }
  const role =
    source.kind === "page" ? field(text, "artifact type") : source.role;
  const decision = role === "decision";
  if (!decision && role !== "test plan") {
    const unknown = !role || role === "ambiguous";
    return result(
      "ARTIFACT_ROLE",
      unknown ? "unable_to_verify" : "not_applicable",
      unknown
        ? "Missing, ambiguous or unreadable artifact role."
        : "Context only: no configured check for this role.",
    );
  }
  const rule = decision ? "DECISION_REVIEW" : "TEST_REVISION_MISMATCH";
  const unknown = () =>
    result(
      rule,
      "unable_to_verify",
      "A required structured field is missing, repeated, unsupported or malformed.",
    );
  const component = field(root.text, "component"),
    other = field(text, "component");
  if (!component || !other) return unknown();
  if (component !== other)
    return result(rule, "not_applicable", "Component identifiers differ.");
  if (decision) {
    const status = field(text, "decision status");
    if (["rejected", "superseded"].includes(status))
      return result(rule, "not_applicable", `Decision is ${status}.`);
    if (status !== "approved") return unknown();
  }
  const proposed = revision(root.text, "proposed revision");
  const referenced = revision(
    text,
    decision ? "approved revision" : "referenced revision",
  );
  if (!proposed || !referenced) return unknown();
  if (referenced === proposed)
    return result(
      rule,
      "passed",
      `Both sources reference revision ${proposed}.`,
    );
  return {
    ...result(
      rule,
      "finding",
      `For ${component}, the ${decision ? "approved decision" : "test plan"} references revision ${referenced}; the change proposes ${proposed}.`,
      decision
        ? "Confirm whether the decision remains applicable."
        : "Ask the validation owner whether the plan needs updating.",
      decision ? "review" : "attention",
    ),
    facts: [
      {
        label: "Component",
        value: values(root.text, "component")[0] || component,
      },
      { label: "Proposed revision (this change)", value: proposed },
      {
        label: decision
          ? "Approved revision in the decision"
          : "Revision in the test plan",
        value: referenced,
      },
    ],
  };
}
function changeSummary(text) {
  const component = values(text, "component");
  return {
    component:
      component.length === 1 && component[0] && component[0].length <= 180
        ? component[0]
        : "",
    currentRevision: revision(text, "current revision"),
    proposedRevision: revision(text, "proposed revision"),
  };
}
// A stable id for an AI-suggested gap, derived from its title and quotes.
function gapId(gap) {
  const parts = [
    String(gap?.title ?? ""),
    ...(Array.isArray(gap?.quotes) ? gap.quotes : []).map((q) =>
      String(q?.text ?? ""),
    ),
  ];
  return (
    "ai:" +
    createHash("sha256")
      .update(JSON.stringify(parts))
      .digest("hex")
      .slice(0, 24)
  );
}
const SOURCE_PATH =
  /^\/(browse\/[A-Z][A-Z0-9_]*-[1-9]\d*|wiki\/pages\/viewpage\.action\?pageId=[1-9]\d{0,18})$/;
module.exports = {
  gapId,
  SOURCE_PATH,
  adfText,
  values,
  field,
  validId,
  validKey,
  sourcePath,
  evaluate,
  changeSummary,
};
