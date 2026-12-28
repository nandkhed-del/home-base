// Checks the second household's copy stays in step with the main app.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { everydayHtml } = require("./make-everyday.js");
const { quick, EVERYDAY_WORDS, monthDays, repeatsIn } = require("../quick.js");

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
test("a month calendar runs in whole weeks from Sunday", () => {
  const l = monthDays(2027, 1);
  assert.equal(l[0], "2027-01-31"); assert.equal(l.length, 35); assert.equal(l.at(-1), "2027-03-06");
  assert.equal(monthDays(2027, 4).length, 42);
});
test("repeats come round after the due date, on the last day of a short month", () => {
  const r = (due, recur) => repeatsIn({ due, recur }, "2027-02-01", "2027-02-28");
  assert.deepEqual(r("2027-02-03", "weekly"), ["2027-02-10", "2027-02-17", "2027-02-24"]);
  assert.deepEqual(r("2027-01-31", "monthly"), ["2027-02-28"]);
  assert.deepEqual(r("2026-02-14", "yearly"), ["2027-02-14"]);
  assert.deepEqual(r("2027-03-05", "weekly"), []); assert.deepEqual(r("2027-02-03", ""), []);
});
