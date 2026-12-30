const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('custom smooth scrolling avoids nested CSS smooth animation and restores the style', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'template.html'), 'utf8');
  const start = html.indexOf('function easeOutCubic(');
  const end = html.indexOf('function focusScrollTarget(', start);
  assert.ok(start !== -1 && end !== -1);

  const root = { style: { scrollBehavior: 'smooth' } };
  const frames = new Map();
  const scrollBehaviors = [];
  let frameId = 0;
  let focused = false;
  let completed = false;
  const context = vm.createContext({
    document: { documentElement: root, querySelector: () => null },
    window: {
      pageYOffset: 0,
      scrollTo: () => scrollBehaviors.push(root.style.scrollBehavior),
    },
    requestAnimationFrame: callback => {
      const id = ++frameId;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: id => frames.delete(id),
    queueHeaderToneUpdate() {},
    focusScrollTarget: () => { focused = true; },
  });
  vm.runInContext(`let _activeSmoothScroll = 0, _smoothScrollBehaviorBefore = null;\n${html.slice(start, end)}`, context);

  const target = { getBoundingClientRect: () => ({ top: 2000 }) };
  context.smoothScrollToSection(target, () => { completed = true; });
  assert.equal(root.style.scrollBehavior, 'auto');
  for (const timestamp of [16, 466, 916]) {
    const [id, callback] = frames.entries().next().value;
    frames.delete(id);
    callback(timestamp);
  }

  assert.ok(scrollBehaviors.length > 0);
  assert.ok(scrollBehaviors.every(behavior => behavior === 'auto'));
  assert.equal(root.style.scrollBehavior, 'smooth');
  assert.equal(focused, true);
  assert.equal(completed, true);
});
