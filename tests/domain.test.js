const test = require("node:test"),
  assert = require("node:assert/strict");
const { doc } = require("./fixtures");
const { adfText, sourcePath, evaluate } = require("../src/domain");
const root = { id: "1", text: " Component: Sensor \n PROPOSED revision: B " };
const source = {
  kind: "page",
  id: "2",
  title: "Plan",
  path: sourcePath("page", "2"),
};
for (const [fields, status] of [
  ["Component: sensor\nReferenced Revision: A", "finding"],
  ["Component: sensor\nReferenced Revision: b", "passed"],
  ["Component: other\nReferenced Revision: A", "not_applicable"],
  ["Component: sensor", "unable_to_verify"],
  [
    "Component: sensor\nReferenced Revision: A\nReferenced Revision: A",
    "unable_to_verify",
  ],
  ["Component: sensor\nReferenced Revision: invalid!", "unable_to_verify"],
]) {
  test(`Test plan ${JSON.stringify(fields)} → ${status}`, () =>
    assert.equal(
      evaluate(root, { ...source, text: `Artifact Type: Test Plan\n${fields}` })
        .status,
      status,
    ));
}
for (const [state, status] of [
  ["approved", "finding"],
  ["superseded", "not_applicable"],
  ["draft", "unable_to_verify"],
])
  test(`Decision ${state}`, () =>
    assert.equal(
      evaluate(root, {
        ...source,
        text: `Artifact Type: Decision\nComponent: sensor\nApproved Revision: A\nDecision Status: ${state}`,
      }).status,
      status,
    ));
for (const [owner, status] of [
  [null, "finding"],
  [{}, "unable_to_verify"],
  [undefined, "unable_to_verify"],
  [{ accountId: "fake" }, "passed"],
])
  test(`Validation ${JSON.stringify(owner)}`, () =>
    assert.equal(
      evaluate(root, { ...source, role: "validation", owner }).status,
      status,
    ));
test("ADF preserves formatting boundaries, content as inert text and refuses opaque or oversized input", () => {
  const adf = doc("plain");
  adf.content.unshift({
    type: "bulletList",
    content: [
      {
        type: "listItem",
        content: [
          {
            type: "heading",
            content: [
              { type: "text", text: "Com", marks: [{ type: "strong" }] },
              { type: "text", text: "ponent: <script>" },
            ],
          },
        ],
      },
    ],
  });
  assert.match(adfText(adf), /Component: <script>\n/);
  assert.equal(adfText(doc("a".repeat(32001))), null);
  assert.equal(
    adfText({ version: 1, type: "doc", content: [{ type: "media" }] }),
    null,
  );
});
test("Only canonical local source paths", () => {
  for (const bad of [
    "https://elsewhere.test/1",
    "../1",
    "1?url=",
    "//host",
    "0",
  ])
    assert.throws(() => sourcePath("page", bad));
  assert.throws(() => sourcePath("jira", "//A-1"));
});
