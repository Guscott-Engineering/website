#!/usr/bin/env node
"use strict";

const DOMAIN = "sandboxda39b2d5191b4418afd21805fa4778cc.mailgun.org";

async function sendSimpleMessage(apiKey) {
  if (!apiKey) {
    throw new Error("Set MAILGUN_API_KEY to a valid Mailgun API key.");
  }

  const form = new FormData();
  form.set("from", `Mailgun Sandbox <postmaster@${DOMAIN}>`);
  form.set("to", "Ayden Guscott <ayden@guscottengineering.com>");
  form.set("subject", "Hello Ayden Guscott");
  form.set("text", "Congratulations Ayden Guscott, you just sent an email with Mailgun! You are truly awesome!");

  const response = await fetch(`https://api.mailgun.net/v3/${DOMAIN}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`api:${apiKey}`).toString("base64")}`,
    },
    body: form,
  });

  if (!response.ok) {
    throw new Error(`Mailgun rejected the message (HTTP ${response.status}).`);
  }

  return response.json();
}

if (require.main === module) {
  sendSimpleMessage(process.env.MAILGUN_API_KEY)
    .then(() => console.log("Mailgun accepted the test message."))
    .catch((error) => {
      console.error(`Mailgun test failed: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = { sendSimpleMessage };
