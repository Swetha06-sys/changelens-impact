// Probe which model responds on the configured endpoint. Never prints the key.
const fs = require("node:fs");
const env = {};
for (const l of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z_]+)=(.*)$/.exec(l.trim());
  if (m) env[m[1]] = m[2];
}
const models = process.argv.slice(2);
(async () => {
  for (const model of models) {
    for (let i = 1; i <= 2; i++) {
      try {
        const r = await fetch(env.OPENAI_BASE_URL + "chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + env.OPENAI_API_KEY,
          },
          body: JSON.stringify({
            model,
            max_tokens: 64,
            response_format: { type: "json_object" },
            messages: [
              { role: "user", content: 'Return the JSON {"ok":true}' },
            ],
          }),
        });
        const t = (await r.text())
          .split(env.OPENAI_API_KEY)
          .join("[key]")
          .replace(/\s+/g, " ")
          .slice(0, 200);
        console.log(model, "try", i, "HTTP", r.status, t);
        if (r.ok) break;
      } catch (e) {
        console.log(
          model,
          "NETWORK",
          (e.cause?.message || e.message).slice(0, 120),
        );
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
})();
