const test = require("node:test");
const assert = require("node:assert/strict");
const { parseEnv, plan } = require("../scripts/sync-env");

test("parseEnv reads KEY=VALUE, ignores comments and blanks, strips quotes", () => {
  const out = parseEnv(
    '# comment\n\nOPENAI_API_KEY=abc-123\nOPENAI_MODEL="gemini-3.5-flash-lite"\nbad line\n',
  );
  assert.deepEqual(out, {
    OPENAI_API_KEY: "abc-123",
    OPENAI_MODEL: "gemini-3.5-flash-lite",
  });
});

test("plan encrypts only the key, skips empty, unknown and unsafe values", () => {
  const { steps, problems } = plan({
    OPENAI_API_KEY: "abc-123",
    OPENAI_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    AI_TIER: "",
    OPENAI_MODEL: "x; rm -rf /",
    SOMETHING_ELSE: "1",
  });
  assert.deepEqual(
    steps.map((s) => [s.name, s.encrypt]),
    [
      ["OPENAI_API_KEY", true],
      ["OPENAI_BASE_URL", false],
    ],
  );
  assert.equal(problems.length, 3);
});
