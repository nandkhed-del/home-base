// Tests for the date and quick-add logic in quick.js. Run with: npm test
const { test, mock } = require("node:test");
const assert = require("node:assert/strict");
const { quick, nextDue, readDate, addressLines } = require("../quick.js");

// Every test runs as if today were Wednesday, December 23, 2026.
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 23, 9, 0, 0) });

const WHO = ["Alex", "Sam"];
const DATES = [{ id: "1", label: "Closing", date: "2027-02-04" }, { id: "2", label: "Move-in day", date: "2027-02-06" }];
const q = text => quick(text, DATES, WHO);

test("reads a month and day, and files it by area", () => {
  assert.deepEqual(q("Inspection Dec 28"), { title: "Inspection", due: "2026-12-28", area: "Purchase" });
});
test("a date that has passed this year means next year", () => {
  assert.equal(q("Sign loan docs Jan 3").due, "2027-01-03");
  assert.equal(q("Pay property tax by 4/10").due, "2027-04-10");
});
test("reads a person at the start or after for/by", () => {
  assert.deepEqual(q("Sam call lender tomorrow"), { title: "Call lender", due: "2026-12-24", owner: "Sam", area: "Purchase" });
  const r = q("Call the school Monday for Alex");
  assert.equal(r.owner, "Alex"); assert.equal(r.due, "2026-12-28"); assert.equal(r.title, "Call the school");
});
test("reads weekdays, next weekday, in N weeks and the Nth", () => {
  assert.equal(q("Call pediatrician Friday").due, "2026-12-25");
  assert.equal(q("Ask about walkthrough next Tuesday").due, "2027-01-05");
  assert.equal(q("Wash newborn clothes in 2 weeks").due, "2027-01-06");
  assert.equal(q("Pick up crib on the 30th").due, "2026-12-30");
  assert.equal(q("Pay sitter on the 1st").due, "2027-01-01");
});
test("plain numbers are not dates", () => {
  assert.equal(q("Buy 2 car seats").due, undefined);
  assert.equal(q("Mail 1099 forms").due, undefined);
  assert.equal(q("Schedule 20 week ultrasound").due, undefined);
  assert.equal(readDate("Call the 24/7 plumber"), null);
});
test("sizes and counts are not dates", () => {
  assert.deepEqual(q("Order 3/4 inch plywood"), { title: "Order 3/4 inch plywood" });
  assert.equal(q("Plan the 2nd birthday party").due, undefined);
  assert.equal(q("Get a 2nd opinion on the roof").due, undefined);
  assert.equal(q("Dentist 1/5 at 3pm").due, "2027-01-05");
  assert.equal(q("Pay the gardener on the 2nd").due, "2027-01-02");
});
test("a big date's name with a new date moves the big date", () => {
  for (const t of ["closing date Feb 5", "move closing to Feb 5", "Closing is now 2/5"]) {
    const r = q(t); assert.equal(r.big && r.big.label, "Closing", t); assert.equal(r.date, "2027-02-05", t);
  }
  assert.equal(q("Book movers for Feb 6").big, undefined);
});
test("with no date, person or area word, only the title comes back", () => {
  assert.deepEqual(q("water the plants"), { title: "Water the plants" });
});

test("a repeating to-do moves on by its interval", () => {
  assert.equal(nextDue({ due: "2026-12-27", recur: "weekly" }), "2027-01-03");
  assert.equal(nextDue({ due: "2026-12-27", recur: "biweekly" }), "2027-01-10");
  assert.equal(nextDue({ due: "2027-01-15", recur: "quarterly" }), "2027-04-15");
  assert.equal(nextDue({ due: "2027-01-15", recur: "yearly" }), "2028-01-15");
});
test("month ends are kept: Jan 31 goes to Feb 28, then back to the 31st", () => {
  assert.equal(nextDue({ due: "2027-01-31", recur: "monthly" }), "2027-02-28");
  assert.equal(nextDue({ due: "2026-11-30", recur: "monthly" }), "2026-12-30");
});
test("one ticked off late skips to the next date still to come, never one in the past", () => {
  assert.equal(nextDue({ due: "2026-11-20", recur: "weekly" }), "2026-12-25");
  assert.equal(nextDue({ due: "2026-08-31", recur: "monthly" }), "2026-12-31");
  assert.equal(nextDue({ due: "2026-12-16", recur: "weekly" }), "2026-12-23");
});
test("a to-do that doesn't repeat keeps its date", () => {
  assert.equal(nextDue({ due: "2026-12-27", recur: "" }), "2026-12-27");
});
test("splits an address into envelope lines", () => {
  assert.deepEqual(addressLines("12 Elm St, Springfield, IL 62701"), ["12 Elm St", "Springfield, IL 62701"]);
  assert.deepEqual(addressLines("12 Elm St, Apt 3, Springfield, IL 62701-1234"), ["12 Elm St, Apt 3", "Springfield, IL 62701-1234"]);
  assert.deepEqual(addressLines("12 Elm St\nSpringfield IL 62701\n"), ["12 Elm St", "Springfield IL 62701"]);
});
test("leaves an address it can't split on one line", () => {
  assert.deepEqual(addressLines("4 Example Lane, London"), ["4 Example Lane, London"]);
  assert.deepEqual(addressLines(""), []);
  assert.deepEqual(addressLines(null), []);
});
