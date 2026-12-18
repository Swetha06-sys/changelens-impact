const test = require("node:test"),
  assert = require("node:assert/strict");
const vm = require("node:vm");
const { build } = require("esbuild");

test("Product adapter: user routes, paged create metadata, ADF write and link payload", async () => {
  const bundle = await build({
    entryPoints: ["src/atlassian.js"],
    bundle: true,
    format: "cjs",
    write: false,
    plugins: [
      {
        name: "mock-product",
        setup(b) {
          b.onResolve({ filter: /^@forge\/api$/ }, () => ({
            path: "api",
            namespace: "mock",
          }));
          b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
            contents:
              "export default {asUser:()=>user}; export const route=(parts,...args)=>String.raw({raw:parts},...args);",
          }));
        },
      },
    ],
  });
  const response = (body, status = 200) => ({
    ok: status < 300,
    status,
    json: async () => body,
  });
  const writes = [];
  const calls = [];
  const user = {
    requestConfluence: async (path) => {
      calls.push(path);
      return response({}, 403);
    },
    requestJira: async (path, options) => {
      calls.push(path);
      if (options) {
        writes.push([path, JSON.parse(options.body)]);
        return response({ id: "3", key: "DEMO-3" }, 201);
      }
      if (path.includes("mypermissions"))
        return response({
          permissions: {
            CREATE_ISSUES: { havePermission: true },
            LINK_ISSUES: { havePermission: true },
          },
        });
      if (path.endsWith("issueLinkType"))
        return response({
          issueLinkTypes: [{ id: "4", name: "Relates", outward: "relates to" }],
        });
      if (path.includes("createmeta")) {
        const startAt = Number(
          new URL(path, "https://fictional.example").searchParams.get(
            "startAt",
          ),
        );
        return response({
          startAt,
          total: 2,
          issueTypes: [
            { id: String(startAt + 1), name: "Task", subtask: startAt === 0 },
          ],
        });
      }
      return response({ id: "1" });
    },
  };
  const sandbox = { module: { exports: {} }, user };
  vm.runInNewContext(bundle.outputFiles[0].text, sandbox);
  const api = sandbox.module.exports.adapter;
  assert.equal((await api.issue("1")).id, "1");
  await assert.rejects(api.page("12"), { status: 403 });
  assert.ok(
    calls.includes("/wiki/api/v2/pages/12?body-format=atlas_doc_format"),
  );
  const options = await api.options("8");
  assert.equal(options.types.length, 1);
  assert.equal(options.types[0].id, "2");
  assert.equal(options.links[0].id, "4");
  await api.create("8", "2", "Review", "First\nSecond");
  await api.link("1", "3", "4");
  assert.equal(writes[0][1].fields.description.content.length, 2);
  assert.equal(writes[1][1].outwardIssue.id, "3");
});
