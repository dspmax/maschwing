const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '..', 'maschwing.py'), 'utf8');
const [html, js] = src.split('<script>');
assert.ok(js && js.includes('</script>'));
const script = js.split('</script>')[0];
new (require('node:vm').Script)(script);
const ids = Array.from(html.matchAll(/\bid="([\w-]+)"/g), m => m[1]);
const unique = new Set(ids);
assert.equal(unique.size, ids.length, 'Duplicate HTML id');
for (const [, id] of script.matchAll(/\b(?:el|text)\('([\w-]+)'/g)) {
  assert.ok(unique.has(id), 'Missing UI element ' + id);
}
console.log('Browser script parses and static element references resolve.');
