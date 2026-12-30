const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('admin config preserves Unicode across repeated reads and saves', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const start = html.indexOf('async function fetchConfig(');
  const end = html.indexOf('/* ── Login ── */', start);
  assert.ok(start !== -1 && end !== -1);

  const original = {
    images: {
      machines: {
        m1: { title: 'Édition spéciale — PC', description: 'Prêt à utiliser 🎮' },
      },
    },
  };
  let content = Buffer.from(JSON.stringify(original), 'utf8').toString('base64');
  const fetch = async (_url, options = {}) => {
    if (options.method === 'PUT') {
      content = JSON.parse(options.body).content;
      return { ok: true, json: async () => ({ content: { sha: 'next-sha' } }) };
    }
    return { ok: true, json: async () => ({ content, sha: 'sha' }) };
  };
  const context = vm.createContext({
    fetch, atob, btoa, TextDecoder, Uint8Array,
    API_BASE: '/config', getPAT: () => 'test-token',
  });
  vm.runInContext(`let config, fileSha;\n${html.slice(start, end)}`, context);

  for (let i = 0; i < 2; i++) {
    const config = await context.fetchConfig('test-token');
    assert.equal(config.images.machines.m1.title, original.images.machines.m1.title);
    assert.equal(config.images.machines.m1.description, original.images.machines.m1.description);
    await context.saveConfig('edit draft');
  }
  assert.deepEqual(JSON.parse(Buffer.from(content, 'base64').toString('utf8')), original);
});

test('listing actions remain usable after rendering during a loading operation', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const start = html.indexOf('function renderCard(');
  const end = html.indexOf('function esc(', start);
  assert.ok(start !== -1 && end !== -1);
  const context = vm.createContext({ busy: true, esc: value => value });
  vm.runInContext(html.slice(start, end), context);

  for (const [sold, draft] of [[false, false], [true, false], [false, true]]) {
    const card = context.renderCard('m1', { title: 'PC' }, sold, draft);
    assert.doesNotMatch(card, /\sdisabled(?:\s|>)/);
  }
});

test('confirmation resolves true on confirm and false on cancel', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const start = html.indexOf('let confirmResolver = null;');
  const end = html.indexOf('/* ── API ── */', start);
  assert.ok(start !== -1 && end !== -1);
  const elements = Object.fromEntries(
    ['confirm-title', 'confirm-message', 'confirm-btn', 'confirm-overlay'].map(id => [
      id, { classList: { add() {}, remove() {} } },
    ])
  );
  const context = vm.createContext({ document: { getElementById: id => elements[id] } });
  vm.runInContext(html.slice(start, end), context);

  const confirmed = context.openConfirm('Delete', 'Are you sure?');
  elements['confirm-btn'].onclick();
  assert.equal(await confirmed, true);

  const cancelled = context.openConfirm('Delete', 'Are you sure?');
  context.closeConfirm();
  assert.equal(await cancelled, false);
});
