// Багш+ хэрэглээний давхаргын regression тест: node tests/ux-regression.cjs
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const ux = fs.readFileSync(path.join(__dirname, '..', 'gm-ux.js'), 'utf8');

test('care forms (тэмдэглэл, судалгаа, эрсдэл) actually submit — data-care-form="" is truthy', () => {
  assert.ok(html.includes("if(!f.hasAttribute('data-care-form'))return;"));
  assert.ok(!/if\(!f\.dataset\.careForm\)return/.test(html));
});

test('new timetable rows are valid from the start of the school year, so past lessons can be planned', () => {
  assert.ok(html.includes("const defaults={valid_from:academicStart,"));
});

test('care reports offer the previous month', () => {
  assert.ok(html.includes('data-period="prevmonth"'));
});

test('previous-month date shift clamps the day and crosses the year', () => {
  const start = ux.indexOf('  const pad = n =>');
  const end = ux.indexOf('  function prevMonthRange()');
  assert.ok(start > 0 && end > start);
  const shiftDay = new Function(ux.slice(start, end) + 'return shiftDay;')();
  assert.strictEqual(shiftDay('2026-03-31', 'prev'), '2026-02-28');
  assert.strictEqual(shiftDay('2028-03-31', 'prev'), '2028-02-29');
  assert.strictEqual(shiftDay('2026-01-15', 'prev'), '2025-12-15');
  assert.strictEqual(shiftDay('2026-12-01', 'yesterday'), '2026-11-30');
  assert.strictEqual(shiftDay('2026-01-01', 'yesterday'), '2025-12-31');
});

test('menu, mobile tabs and grade flow stay in place', () => {
  assert.ok(html.includes("const mobileNav=['home','pulse','grades','ai','modules']") || /mobileNav\s*=\s*\['home','pulse','grades','ai','modules'\]/.test(html));
  assert.ok(html.includes('<div id="grades" class="view">'));
  assert.ok(html.includes('<script src="gm-ux.js"></script>'));
});
