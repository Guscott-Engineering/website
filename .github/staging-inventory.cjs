// Generate a preview by default. --production-candidate only prepares files offline.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(file, 'utf8');
const production = process.argv.includes('--production-candidate');
const out = production ? 'production-candidate/' : 'preview/';
fs.mkdirSync(out,{recursive:true});
const write = (file, data) => fs.writeFileSync(out + file, data);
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
const escape = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function initial(sold) {
  return Object.entries(machines).filter(([,m]) => m.sold === sold)
    .map(([id,m]) => '<article class="ge-card ge-card--pad" data-listing="' + id + '"><h3>' +
      escape(m.title) + '</h3><p>' + (sold ? 'Sold' : 'In stock') + ' · ' +
      escape(m.price || 'Contact for price') + '</p>' + summary(m,escape) + '</article>')
    .join('') || (sold ? '' : '<p>No PCs currently available.</p>');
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

function summary(machine, escape) {
  return '<dl class="inventory-specs">' + ['CPU','GPU','RAM','Storage']
    .filter(k => machine.specs?.[k])
    .map(k => '<div><dt>' + k + '</dt><dd>' + escape(machine.specs[k]) + '</dd></div>')
    .join('') + '</dl>';
}

const url='https://guscottengineering.com/';
const portfolioTag=portfolio.gallery.tag;
const aboutTag=about['about-workdesk'].tag;
const copy={"8": {"cpu": "Intel Core i5-6500 (3.20 GHz)", "gpu": "NVIDIA GeForce GTX 1050 Ti", "description": "For assignments, browsing and lighter games. Windows 11 compatibility and licensing need verification before purchase."}, "6": {"cpu": "AMD Ryzen 5 5500 (6 Cores / 12 Threads, up to 4.2 GHz Boost)", "gpu": "NVIDIA GeForce RTX 4060", "description": "For 1080p gaming and streaming."}, "7": {"cpu": "AMD Ryzen 7 5800XT (8 Cores / 16 Threads, up to 4.8 GHz Boost)", "gpu": "NVIDIA GeForce RTX 4060", "description": "For gaming, editing and multitasking."}};
const pinned={"PC1": ["IMG_6187_5356d4", "IMG_6180_5356d4", "IMG_6181_5356d4", "IMG_6183_5356d4", "IMG_6184_5356d4", "IMG_6185_5356d4", "IMG_6186_5356d4", "IMG_6188_5356d4", "IMG_6189_5356d4", "IMG_6190_5356d4", "IMG_6187", "IMG_6190", "IMG_6189", "IMG_6188", "IMG_6186", "IMG_6185", "IMG_6184", "IMG_6183", "IMG_6182", "IMG_6181", "IMG_6180"], "PC2": ["img19_5356d4", "img23_5356d4", "img5_5356d4", "img11_5356d4", "img15_5356d4", "img23", "img19", "img15", "img11", "img5"], "PC3": ["IMG_2944_5356d4", "IMG_2958_5356d4", "IMG_3016_5356d4", "IMG_2986_5356d4", "IMG_2944", "IMG_2945", "IMG_2978", "IMG_3016", "IMG_3024"], "PC6": ["IMG_4987", "IMG_4984", "IMG_4991", "IMG_4964", "IMG_4980", "IMG_4985"], "PC7": ["high_res_pc_build_9", "high_res_pc_build_10", "high_res_pc_build_7", "high_res_pc_build_6", "high_res_pc_build_5", "high_res_pc_build_1"], "PC8": ["IMG_4276", "IMG_4285", "IMG_4282", "IMG_4288", "IMG_4274"], "portfolio": ["IMG_4594", "IMG_4620", "IMG_4621", "IMG_4201"], "PC5": ["IMG_4987", "IMG_4984", "IMG_4991", "IMG_4964", "IMG_4980", "IMG_4985"], "about": ["IMG_4241_5356d4", "IMG_4241"]};
async function list(tag){
  if(!tag || tag==='PC4' && process.env.OFFLINE) return [];
  const preferred=pinned[tag]||[];
  let ids=preferred;
  if(!process.env.OFFLINE){
    try{
      const result=await fetch('https://res.cloudinary.com/'+cloudName+'/image/list/'+encodeURIComponent(tag)+'.json',{signal:AbortSignal.timeout(9000)});
      if(result.status===404) return [];
      if(!result.ok) throw Error('HTTP '+result.status);
      ids=(await result.json()).resources.map(x=>x.public_id);
    }catch(e){console.warn('Gallery unavailable',tag,e.message)}
  }
  const ordered=[...preferred.filter(n=>ids.includes(n)),...ids];
  const seen=new Set();
  return ordered.filter(n=>{
    if(!/^[\w/-]+$/.test(n))return false;
    const normal=n.replace(/_5356d4$/,'');
    if(seen.has(normal))return false;
    seen.add(normal);return true
  })
}
async function build(){
  const tags=new Set([portfolioTag,aboutTag,...Object.values(machines).map(m=>m.tag)]);
  const photos=Object.fromEntries(await Promise.all([...tags].map(async tag=>[tag,await list(tag)])));
  const data={photos,cloudName,machines,copy,portfolioTag,storageKey:production?null:key};
  const asset=(id,w)=>'https://res.cloudinary.com/'+cloudName+'/image/upload/f_auto,q_auto,c_limit,w_'+w+'/'+id+'.jpg';
  const imageAttrs=(id,defaultWidth,widths,sizes)=>{
    if(!id)return 'src="favicon.svg"';
    const candidates=widths.map(w=>asset(id,w)+' '+w+'w').join(', ');
    return 'sizes="'+sizes+'" srcset="'+candidates+'" src="'+asset(id,defaultWidth)+'"';
  };
  const lead=photos[machines.m6?.tag]?.[0]||photos[portfolioTag][0]||Object.values(photos).flat()[0];
  const seo=production?'<link rel="canonical" href="'+url+'"><script type="application/ld+json">'+
    JSON.stringify({'@context':'https://schema.org','@type':'Organization',name:'Guscott Engineering',url})+'</script>':
    '<meta name="robots" content="noindex,nofollow"><link rel="alternate" type="application/json" href="staging-inventory.json">';
  const banner=production?'':'<aside class="stageFlag">Staging · Test copy · <a href="test-cms.html">Test CMS</a> · Inquiries are preview only</aside>';
  const home=read('.github/v8.html')
    .replace('<!-- SEARCH -->',()=>seo)
    .replace('src="<!-- HERO -->"',()=>imageAttrs(lead,1440,[480,800,1120,1440],'(max-width:800px) 100vw, 61vw'))
    .replace('src="<!-- PORTRAIT -->"',()=>imageAttrs(photos[aboutTag][0]||'IMG_4241_5356d4',880,[400,640,880],'(max-width:800px) 94vw, (max-width:1440px) 43vw, 616px'))
    .replace('<!-- STAGING -->',()=>banner)
    .replace('<!-- STOCK -->',()=>initial(false))
    .replace('<!-- PAST -->',()=>initial(true))
    .replace('<!-- DATA -->',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
  assert.doesNotMatch(home,/<!-- (DATA|SEARCH|STOCK|PAST|STAGING|PORTRAIT|HERO) -->/);
  for(const [,code] of home.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(code);
  for(const id of Object.keys(machines))assert.ok(home.includes('data-listing="'+id+'"'));
  for(const id of ['available','portfolio','contact','custom','pcs','work','buying','faq','about','top'])
    assert.equal(home.split('id="'+id+'"').length,2,id);
  if(production){
    assert.doesNotMatch(home,/noindex|test-cms\.html|staging-inventory.json/);
    write('robots.txt','User-agent: *\nAllow: /\nSitemap: '+url+'sitemap.xml\n');
    write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+url+'</loc></url></urlset>');
    write('.htaccess',String.raw`RewriteEngine On
RewriteCond %{HTTP_HOST} ^(www\.)?guscottengineering\.com$ [NC]
RewriteCond %{THE_REQUEST} \s/+index\.html[?\s] [NC]
RewriteRule ^index\.html$ https://guscottengineering.com/ [R=301,L]
RewriteCond %{HTTP_HOST} ^(www\.)?guscottengineering\.com$ [NC]
RewriteCond %{HTTPS} !=on [OR]
RewriteCond %{HTTP_HOST} ^www\. [NC]
RewriteRule ^ https://guscottengineering.com%{REQUEST_URI} [R=301,L]
`);
    fs.copyFileSync('favicon.svg',out+'favicon.svg');
  }else{
    assert.ok(home.includes('noindex') && !home.includes('rel="canonical"'));
    assert.doesNotMatch(admin,/api\.github|gh_pat|Authorization:|getPAT|type="password"|cloudinary-config\.json|API_BASE/i);
    assert.equal((admin.match(/fetch\(/g)||[]).length,1);
    assert.ok(admin.includes(key) && admin.includes('localStorage.setItem'));
    write('staging-inventory.json',inventory);
    write('test-cms.html',admin);
  }
  write('index.html',home)
}
build().catch(e=>{console.error(e);process.exitCode=1});

