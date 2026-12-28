// Checks the second household's copy stays in step with the main app.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { everydayHtml } = require("./make-everyday.js");
const { quick, EVERYDAY_WORDS } = require("../quick.js");

test("everyday/index.html matches index.html (run npm run everyday if this fails)", () => {
  assert.equal(fs.readFileSync(path.join(__dirname, "../everyday/index.html"), "utf8"), everydayHtml());
});
test("quick add files everyday to-dos under Health, Travel and Money", () => {
  const area = t => quick(t, [], ["Alex", "Sam"], EVERYDAY_WORDS).area;
  assert.equal(area("Refill prescription"), "Health");
  assert.equal(area("Sam call the dentist"), "Health");
  assert.equal(area("Book flights to see the family"), "Travel");
  assert.equal(area("Renew passport"), "Travel");
  assert.equal(area("Pay insurance bill"), "Money & admin");
  assert.equal(area("Fix the porch light"), undefined);
});
