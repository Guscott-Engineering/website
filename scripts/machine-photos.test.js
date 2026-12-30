const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('available and sold build galleries both use naturally sorted photos', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'template.html'), 'utf8');
  assert.equal(
    (html.match(/fetchMachineImages\(config\.cloudName, machine\.tag\)/g) || []).length,
    2
  );
  assert.doesNotMatch(html, /fetchCloudinaryImages\(config\.cloudName, machine\.tag\)/);
});

test('build photos follow natural filename order regardless of upload order', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'template.html'), 'utf8');
  const start = html.indexOf('async function fetchCloudinaryImages(');
  const end = html.indexOf('function setImageHints(', start);
  assert.ok(start !== -1 && end !== -1);

  const ids = ['folder/photo10', 'folder/photo2', 'folder/photo1', 'folder/photo12', 'folder/photo3'];
  const context = vm.createContext({
    fetch: async () => ({ ok: true, json: async () => ({ resources: ids.map(public_id => ({ public_id })) }) }),
    getCloudinaryUrl: (_cloud, id) => id,
    console,
  });
  vm.runInContext(html.slice(start, end), context);

  for (const order of [ids, [...ids].reverse()]) {
    ids.splice(0, ids.length, ...order);
    const images = await context.fetchMachineImages('cloud', 'tag');
    assert.deepEqual(Array.from(images, image => image.public_id), [
      'folder/photo1', 'folder/photo2', 'folder/photo3', 'folder/photo10', 'folder/photo12',
    ]);
    assert.match(images[0].secure_url, /folder\/photo1\.jpg$/);
  }
});

test('build photo sorting uses filenames before folder names and resolves ties', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'template.html'), 'utf8');
  const start = html.indexOf('async function fetchCloudinaryImages(');
  const end = html.indexOf('function setImageHints(', start);
  assert.ok(start !== -1 && end !== -1);
  let resources = [
    { public_id: 'a/photo10' }, { public_id: 'z/photo2' },
    { public_id: 'b/photo1' }, { public_id: 'a/photo1' },
  ];
  const context = vm.createContext({
    fetch: async () => ({ ok: true, json: async () => ({ resources }) }),
    getCloudinaryUrl: (_cloud, id) => id,
    console,
  });
  vm.runInContext(html.slice(start, end), context);

  const images = await context.fetchMachineImages('cloud', 'tag');
  assert.deepEqual(Array.from(images, image => image.public_id), [
    'a/photo1', 'b/photo1', 'z/photo2', 'a/photo10',
  ]);
  resources = [];
  assert.equal((await context.fetchMachineImages('cloud', 'tag')).length, 0);
});
