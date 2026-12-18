const test = require("node:test");
const assert = require("node:assert/strict");
const { mount, fixture } = require("./ui-harness");

test("Local panel workflow: analyze, inspect evidence, confirm creation and re-analyze", async () => {
  const f = fixture();
  f.pages["11"].title = "<script>fictional title</script>";
  const t = await mount({ f });
  try {
    assert.equal(t.articles().length, 3);
    assert.equal(t.doc.querySelector("article script"), null);
    assert.match(
      t.doc.querySelector("#results").textContent,
      /<script>fictional title/,
    );
    const row = t
      .articles()
      .find((a) => /Test plan revision differs/.test(a.textContent));
    t.button(/View details/, row).click();
    await t.until(() => row.querySelector("a.cl-evidence-link"), "expanded");
    row.querySelector("a.cl-evidence-link").click();
    assert.equal(t.opened.length, 1);
    t.button(/Create follow-up…/, row).click();
    await t.until(() => t.doc.querySelector("form.cl-form"), "draft");
    assert.equal(f.created.length, 0);
    const form = t.doc.querySelector("form.cl-form");
    for (const s of form.querySelectorAll("select")) s.selectedIndex = 1;
    form.querySelector("input").value = "Edited by reviewer";
    form.requestSubmit();
    await t.until(() => f.created.length === 1, "created");
    await t.settled();
    assert.equal(f.created[0][2], "Edited by reviewer");
    assert.equal(f.links.length, 1);
    assert.match(
      t.doc.querySelector("#status").textContent,
      /Created and linked/,
    );
    f.issues["2"].fields.assignee = { accountId: "user" };
    await t.analyze();
    assert.equal(t.articles().length, 2);
    Object.assign(f.issues, fixture("B").issues);
    Object.assign(f.pages, fixture("B").pages);
    await t.analyze();
    assert.match(
      t.doc.querySelector("#results").textContent,
      /No potential issues found in the supported sources checked/,
    );
  } finally {
    t.close();
  }
});
