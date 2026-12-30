const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('admin config preserves Unicode across repeated reads and saves', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const start = html.indexOf('function githubAccessHint(');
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

test('save errors explain possible write access problems without hiding GitHub errors', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const start = html.indexOf('function githubAccessHint(');
  const end = html.indexOf('/* ── Login ── */', start);
  assert.ok(start !== -1 && end !== -1);

  let status = 404;
  const fetch = async (_url, options = {}) => options.method === 'PUT'
    ? { ok: false, status, json: async () => ({ message: 'Not Found' }) }
    : { ok: true, json: async () => ({ sha: 'sha' }) };
  const context = vm.createContext({
    fetch, btoa, API_BASE: '/config', getPAT: () => 'test-token',
  });
  vm.runInContext(`let config = {}, fileSha;\n${html.slice(start, end)}`, context);

  for (status of [401, 403, 404]) {
    await assert.rejects(context.saveConfig('edit'), error => {
      assert.match(error.message, new RegExp(`Save failed \\(${status}\\): Not Found`));
      assert.match(error.message, /Contents: Read and write/);
      assert.match(error.message, /account can write/);
      return true;
    });
  }
  status = 500;
  await assert.rejects(context.saveConfig('edit'), error => {
    assert.match(error.message, /Save failed \(500\): Not Found/);
    assert.doesNotMatch(error.message, /Contents: Read and write/);
    return true;
  });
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

test('published cards can be unpublished and drafts show the correct publish destination', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const start = html.indexOf('function renderCard(');
  const end = html.indexOf('function esc(', start);
  assert.ok(start !== -1 && end !== -1);
  const context = vm.createContext({ esc: value => value });
  vm.runInContext(html.slice(start, end), context);

  for (const sold of [false, true]) {
    const machine = { title: 'PC', sold };
    assert.match(context.renderCard('m1', machine, sold), /unpublishMachine\('m1'\)/);
    const draft = context.renderCard('m1', machine, false, true);
    assert.doesNotMatch(draft, /unpublishMachine/);
    assert.match(draft, sold ? /Publish → Portfolio/ : /Publish → Available/);
  }
});

test('unpublishing and republishing preserves build data and sold status', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const start = html.indexOf('async function publishMachine(');
  const end = html.indexOf('/* ── Add Form ── */', start);
  assert.ok(start !== -1 && end !== -1);

  for (const sold of [false, true]) {
    const original = { title: 'PC', specs: { CPU: 'Test' }, ...(sold ? { sold: true } : {}) };
    let remote = { images: { machines: { m1: structuredClone(original) } } };
    let saves = 0;
    const context = vm.createContext({
      config: null, busy: false, getPAT: () => 'token',
      setLoading: on => { context.busy = on; },
      fetchConfig: async () => { context.config = structuredClone(remote); },
      saveConfig: async () => { saves++; remote = structuredClone(context.config); },
      render() {}, showToast() {},
    });
    vm.runInContext(html.slice(start, end), context);

    await context.unpublishMachine('m1');
    assert.deepEqual(remote.images.machines.m1, { ...original, draft: true });
    await context.unpublishMachine('m1');
    assert.equal(saves, 1);
    await context.publishMachine('m1');
    assert.deepEqual(remote.images.machines.m1, original);
    assert.equal(saves, 2);
  }
});

test('unpublish reports save errors without claiming success', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const start = html.indexOf('async function publishMachine(');
  const end = html.indexOf('/* ── Add Form ── */', start);
  assert.ok(start !== -1 && end !== -1);
  const messages = [];
  const context = vm.createContext({
    config: { images: { machines: { m1: { title: 'PC' } } } }, busy: false,
    getPAT: () => 'token', setLoading() {}, fetchConfig: async () => {},
    saveConfig: async () => { throw new Error('denied'); }, render() {},
    showToast: (message, type) => messages.push({ message, type }),
  });
  vm.runInContext(html.slice(start, end), context);

  await context.unpublishMachine('m1');
  assert.deepEqual(messages, [{ message: 'Unpublish failed: denied', type: 'error' }]);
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
