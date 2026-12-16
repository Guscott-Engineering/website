"use strict";

const assert = require("node:assert/strict");
const { test, mock } = require("node:test");
const { sendSimpleMessage } = require("./mailgun-test");

test("sends the sample message using the supplied key", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({ id: "message-id" }),
  }));
  try {
    assert.deepEqual(await sendSimpleMessage("test-key"), { id: "message-id" });
    const [url, options] = fetchMock.mock.calls[0].arguments;
    assert.equal(url, "https://api.mailgun.net/v3/sandboxda39b2d5191b4418afd21805fa4778cc.mailgun.org/messages");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, `Basic ${Buffer.from("api:test-key").toString("base64")}`);
    assert.equal(options.body.get("from"), "Mailgun Sandbox <postmaster@sandboxda39b2d5191b4418afd21805fa4778cc.mailgun.org>");
    assert.equal(options.body.get("to"), "Ayden Guscott <ayden@guscottengineering.com>");
    assert.equal(options.body.get("subject"), "Hello Ayden Guscott");
    assert.equal(options.body.get("text"), "Congratulations Ayden Guscott, you just sent an email with Mailgun! You are truly awesome!");
  } finally {
    fetchMock.mock.restore();
  }
});

test("requires a key before contacting Mailgun", async () => {
  const fetchMock = mock.method(globalThis, "fetch");
  try {
    await assert.rejects(sendSimpleMessage(""), /MAILGUN_API_KEY/);
    assert.equal(fetchMock.mock.callCount(), 0);
  } finally {
    fetchMock.mock.restore();
  }
});

test("reports a Mailgun rejection", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async () => ({ ok: false, status: 401 }));
  try {
    await assert.rejects(sendSimpleMessage("test-key"), /HTTP 401/);
  } finally {
    fetchMock.mock.restore();
  }
});
