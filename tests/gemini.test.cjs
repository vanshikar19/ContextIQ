// Exercise the static site's key lifecycle without making a real API call.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  vm = require("node:vm");
function setup() {
  const nodes = {},
    calls = [],
    replies = [];
  const $ = (id) =>
    (nodes[id] ??= {
      value: "",
      classList: { toggle() {} },
      querySelector() {
        return {};
      },
      focus() {},
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
        this.onclose?.();
      },
    });
  const context = {
    $,
    window: { addEventListener() {} },
    setTimeout,
    clearTimeout,
    AbortController,
    status() {},
    toast() {},
    settings() {},
    async fetch(url, options) {
      calls.push({ url, options });
      const [status, body] = replies.shift();
      return { ok: status === 200, status, json: async () => body };
    },
  };
  const gemini = vm.runInNewContext(
    fs.readFileSync("web/gemini.js", "utf8") + ";gemini",
    context,
  );
  async function connect(status = 200) {
    $("gemini-toggle").onclick();
    $("gemini-key").value = "fictional-credential-not-a-valid-key";
    replies.push([
      status,
      {
        models: [
          {
            name: "models/gemini-2.5-flash",
            supportedGenerationMethods: ["generateContent"],
          },
        ],
      },
    ]);
    await $("connect-form").onsubmit({ preventDefault() {} });
    assert.equal($("gemini-key").value, "");
  }
  return { gemini, $, calls, replies, connect };
}
const turn = () => ({
  q: "When?",
  search: "When?",
  answer: "original",
  flags: [],
  hits: [[["private.pdf", 1, "It opens at noon."]]],
});
const reply = (text) => [
  200,
  { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] },
];
test("no requests without opt-in, after disconnect, without evidence or on conflict", async () => {
  const { gemini, $, calls, connect } = setup();
  await gemini.answer(turn());
  assert.equal(calls.length, 0);
  await connect();
  const id = gemini.session();
  await gemini.answer({ ...turn(), flags: [1] }, id);
  await gemini.answer({ ...turn(), hits: [] }, id);
  $("disconnect").onclick();
  await gemini.answer(turn(), id);
  assert.equal(calls.length, 1);
  assert.equal($("mode").value, "Excerpts");
});
test("key stays in Google header; only cited results replace local answer", async () => {
  const { gemini, calls, connect, replies } = setup();
  await connect();
  const t = turn();
  replies.push(reply("At noon. [1]"));
  await gemini.answer(t, gemini.session());
  assert.equal(t.answer, "At noon. [1]");
  for (const { url, options } of calls) {
    assert.equal(
      new URL(url).origin,
      "https://generativelanguage.googleapis.com",
    );
    assert.ok(options.headers["x-goog-api-key"]);
    assert.doesNotMatch(
      url + (options.body || "") + JSON.stringify(t),
      /fictional-credential/,
    );
    assert.equal(options.redirect, "error");
  }
  assert.doesNotMatch(calls[1].options.body, /private\.pdf/);
});
test("invalid key, quota, invalid references and blocked answers fall back", async () => {
  const { gemini, $, connect, replies } = setup();
  await connect(403);
  assert.equal($("mode").value, "Excerpts");
  await connect();
  for (const res of [
    [429, {}],
    reply("Unsupported [2]"),
    reply("No citation"),
    [200, {}],
  ]) {
    const t = turn();
    replies.push(res);
    await gemini.answer(t, gemini.session());
    assert.equal(t.answer, "original");
    assert.match(t.tag, /browser results/);
  }
});
