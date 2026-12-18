const { fixture } = require("./fixtures");
const { assess } = require("../src/assessment");
async function main() {
  console.log("LOCAL FIXTURE MODE — fictional data; no Atlassian connection.");
  for (const name of ["A", "B"]) {
    const a = await assess(fixture(name).api, "1");
    console.log(`Scenario ${name}`);
    console.table(
      a.checks.map(({ rule, status, explanation }) => ({
        rule,
        status,
        explanation,
      })),
    );
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
