// Run only from the develop preview job. Read the CMS export without writing to it.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(file, 'utf8');
const write = (file, data) => fs.writeFileSync('preview/' + file, data);
const {cloudName, images: {hero, about, portfolio, machines: source}} =
  JSON.parse(read('cloudinary-config.json'));
assert.match(cloudName, /^[\w-]+$/);
const machines = {};
for (const [id, item] of Object.entries(source)) {
  if (item.draft) continue;
  assert.match(id, /^m\d+$/);
  assert.ok(item.title?.trim() && typeof item.tag === 'string');
  const {title, tag, description = '', specs = {}, sold = false} = item;
  const price = String(item.price ?? '').trim();
  machines[id] = {title, tag, description, specs, sold: Boolean(sold),
    price: /^[\d,.]+$/.test(price) ? '$' + price : price};
}
const inventory = JSON.stringify({cloudName,images:{hero,about,portfolio,machines}});
const key = 'ge.preview.' + require('node:crypto').createHash('sha256').update(inventory).digest('hex').slice(0,16);
write('staging-inventory.json',inventory);

// Use the same four fields for initial HTML and enhanced cards.
function summary(machine, escape) {
  return '<dl class="inventory-specs">' + ['CPU','GPU','RAM','Storage']
    .filter(k => machine.specs?.[k])
    .map(k => '<div><dt>' + k + '</dt><dd>' + escape(machine.specs[k]) + '</dd></div>')
    .join('') + '</dl>';
}
const escape = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function initial(sold) {
  return Object.entries(machines).filter(([,m]) => m.sold === sold)
    .map(([id,m]) => '<article class="ge-card ge-card--pad" data-listing="' + id + '"><h3>' +
      escape(m.title) + '</h3><p>' + (sold ? 'Sold' : 'In stock') + ' · ' +
      escape(m.price || 'Contact for price') + '</p>' + summary(m,escape) + '</article>')
    .join('') || (sold ? '' : '<p>No PCs currently available.</p>');
}
function gallery(config, machine) {
  // Hold the sold workstation only while it shares the white PC's tag.
  if (!machine.tag || (machine.id === 'm9' && machine.tag === 'PC6' &&
      config.images.machines.m6?.tag === machine.tag)) return Promise.resolve([]);
  return fetchCloudinaryImages(config.cloudName, machine.tag);
}
function responsive(url) {
  return [400,720,1080,1440].map(w =>
    url.replace('/upload/f_auto,q_auto/', '/upload/f_auto,q_auto,c_limit,w_' + w + '/') + ' ' + w + 'w'
  ).join(', ');
}

// Keep existing CMS controls. Replace login and GitHub persistence in the preview only.
const admin = read('admin.html')
  .replace(/<!-- Login Screen -->[\s\S]*?<!-- Admin Screen -->/, '')
  .replace(/const REPO =[\s\S]*?let config = null;/, "let config = null;")
  .replace(/function getPAT\(\).*\n/, '')
  .replace(/async function fetchConfig[\s\S]*?(?=document.getElementById\('available-list'\).addEventListener)/, `
async function fetchConfig() {
  const saved = localStorage.getItem('${key}');
  if (saved) { config = JSON.parse(saved); return; }
  const response = await fetch('staging-inventory.json', {cache:'no-store'});
  if (!response.ok) throw Error('Sample inventory unavailable');
  config = await response.json();
}
async function saveConfig() {
  localStorage.setItem('${key}', JSON.stringify(config));
}
function resetPreview() {
  localStorage.removeItem('${key}');
  location.reload();
}
`)
  .replace('busy = on;', 'busy = on; if (!busy && config) render();')
  .replaceAll('fetchConfig(getPAT())', 'fetchConfig()')
  .replace(/\/\* ── Auto-login[\s\S]*?<\/script>/, `
document.getElementById('admin-screen').style.display = 'block';
refreshData();
</script>`)
  .replace(/<a class="repo-link".*?<\/a>/, '<a class="repo-link" href="./">View preview</a>')
  .replace('handleLogout()">Logout', 'resetPreview()">Reset test edits')
  .replace('⚡ Guscott Admin', 'Test CMS · This browser only')
  .replace('make them live on the site', 'show them in your preview')
  .replace('This will commit to the repo.', 'Only your browser copy will change.')
  .replace('<head>', `<head><meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="connect-src 'self'; form-action 'none'">`);
const home = read('preview/index.html')
  .replaceAll('cloudinary-config.json', 'staging-inventory.json')
  .replace('const nextConfig = await response.json();',
    `const nextConfig = JSON.parse(localStorage.getItem('${key}')) ?? await response.json();`)
  .replace('<body>', '<body><aside style="position:fixed;bottom:0;left:0;z-index:99999;background:#112;color:white;padding:6px">Staging · Test copy · <a style="color:white" href="test-cms.html">Test CMS</a></aside>')
  .replace('<head>', '<head><style>.inventory-specs{font-size:13px;margin:12px 0;line-height:1.45}.inventory-specs div{display:flex;gap:12px;justify-content:space-between;padding:6px 0;border-top:1px solid #8899aa44}.inventory-specs dd{text-align:right;margin:0;overflow-wrap:anywhere}.inventory-specs dt{font-weight:600}.ge-sold-card .inventory-specs{color:white}</style>')
  .replaceAll('fetchCloudinaryImages(config.cloudName, machine.tag)', 'gallery(config, machine)')
  .replace('async function fetchCloudinaryImages(cloudName, tag) {',
    () => [summary,gallery,responsive].join('\n') + '\nasync function fetchCloudinaryImages(cloudName, tag) {')
  .replace('/image/list/${tag}.json', '/image/list/${encodeURIComponent(tag)}.json')
  .replaceAll('${file.public_id}.jpg', "${file.public_id.split('/').map(encodeURIComponent).join('/')}.jpg")
  .replace('if (images.length === 0) continue;', '')
  .replace('container.innerHTML = \'\';', '')
  .replace("if (availSection) availSection.style.display = 'none';",
    "container.innerHTML = '<p>No PCs currently available.</p>';")
  .replace('for (const { machine, images } of machineDecks)',"container.innerHTML = ''; for (const { machine, images } of machineDecks)")
  .replace('Ready to ship', 'Available PCs')
  .replace(/Each machine is fully assembled,[^<]+/, 'Preview of the development inventory. Changes in the test CMS stay in this browser.')
  .replace('const decks = [];\n    for (const machine of machines) {',
    'const decks = [];\n    const photos = await Promise.all(machines.map(m => gallery(config,m)));\n    for (const machine of machines) {')
  .replace('const images = await gallery(config, machine);','const images = photos[decks.length];')
  .replace(/<img class="ge-cloudinary-image ge-machine-main" [^>]+>/g, img =>
    "${mainImg ? `" + img.replace('alt="${titleAttr}"','srcset="${responsive(mainImg.secure_url)}" sizes="(max-width: 750px) 95vw, 480px" alt="${titleAttr} — build photo"') +
    "` : '<span style=\"display:block;padding:20px;color:white\">Photos pending</span>'}")
  .replace('imgEl.src = nextSrc;',`imgEl.src = nextSrc;
  if (nextSrc.includes('/upload/f_auto,q_auto/')) {
    imgEl.sizes = imgEl.id === 'ge-modal-img' ? '90vw' : '(max-width: 750px) 95vw, 480px';
    imgEl.srcset = responsive(nextSrc);
  }`)
  .replace('${priceText}</p>', '${priceText}</p>${summary(machine,escapeHtmlText)}')
  .replace('Portfolio build · sold</p>', 'Sold · ${escapeHtmlText(machine.price || "Price unavailable")}</p>${summary(machine,escapeHtmlText)}')
  .replace('>${k}</span>', '>${escapeHtmlText(k)}</span>')
  .replace('>${v}</span>', '>${escapeHtmlText(v)}</span>')
  .replace('alt="${data.title} photo', 'alt="${escapeHtmlAttribute(data.title)} photo')
  .replace('<!-- Machine cards injected by staging-inventory.json loader -->', () => initial(false))
  .replace('<div id="sold-builds-carousel"', () => '<div id="sold-inventory" class="ge-avail-grid">' + initial(true) + '</div><div id="sold-builds-carousel"')
  .replace('await loadSoldBuilds(config);',`await loadSoldBuilds(config);
  const fallback = document.getElementById('sold-inventory');
  if (fallback && (document.querySelector('.ge-sold-card') ||
    !Object.values(config.images.machines).some(m => m.sold && !m.draft))) fallback.remove();`);
assert.ok(home.includes('id="sold-inventory"') && home.includes('srcset=') && home.includes('photos[decks.length]'));
for (const id of Object.keys(machines)) assert.ok(home.includes('data-listing="' + id + '"'));
for (const html of [admin,home]) {
  assert.ok(html.includes(key) && html.includes('staging-inventory.json') && html.includes('noindex'));
  assert.doesNotMatch(html, /api\.github|gh_pat|Authorization:|getPAT|type="password"|cloudinary-config\.json|API_BASE/i);
  for (const [,code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(code);
}
assert.equal((admin.match(/fetch\(/g) || []).length, 1);
assert.ok(admin.includes('localStorage.setItem') && admin.includes('refreshData();'));
assert.ok(home.includes('localStorage.getItem'));
write('index.html', home);
write('test-cms.html', admin);
