// Tests for the grocery list, care sheet and house file logic in quick.js. Run with: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { AISLES, aisle, groceryItems, sheetText, thingParse, thingBody, isDay, addDays, closedSpan, closedDays, kidParse, kidBody, kidDay, kidWeek, isBag } = require("../quick.js");

test("groceries land in the part of the shop they're found in", () => {
  assert.equal(aisle("Bananas"), "Produce");
  assert.equal(aisle("2 whole milk"), "Dairy and eggs");
  assert.equal(aisle("Eggs"), "Dairy and eggs");
  assert.equal(aisle("Sourdough bread"), "Bakery");
  assert.equal(aisle("Chicken thighs"), "Meat and fish");
  assert.equal(aisle("Basmati rice"), "Pantry");
  assert.equal(aisle("Paper towels"), "Household");
  assert.equal(aisle("Diapers size 2"), "Baby");
  assert.equal(aisle("Birthday card"), "Other");
});
test("a word inside another, or a shelf version of something fresh, doesn't mislead it", () => {
  assert.equal(aisle("Eggplant"), "Produce");
  assert.equal(aisle("Baby spinach"), "Produce");
  assert.equal(aisle("Ice cream"), "Frozen");
  assert.equal(aisle("Frozen peas"), "Frozen");
  assert.equal(aisle("Orange juice"), "Drinks");
  assert.equal(aisle("Tomato sauce"), "Pantry");
  assert.equal(aisle("Chicken broth"), "Pantry");
  assert.equal(aisle("Peanut butter"), "Pantry");
  assert.equal(aisle("Butternut squash"), "Produce");
  assert.equal(aisle("Dish soap"), "Household");
});
test("every aisle an item can land in is one the list shows", () => {
  for (const n of ["Milk", "Wipes", "Soap", "Ice", "Tea", "Jam", "Ham", "Naan", "Kale", "Oats", "Stamps"]) assert.ok(AISLES.includes(aisle(n)), n);
});
test("several groceries typed at once become one item each", () => {
  assert.deepEqual(groceryItems("milk, eggs,  bananas"), ["Milk", "Eggs", "Bananas"]);
  assert.deepEqual(groceryItems("mac and cheese\nmilk, Milk"), ["Mac and cheese", "Milk"]);
  assert.deepEqual(groceryItems(" , "), []);
});
test("the care sheet message leaves out empty lines", () => {
  assert.equal(sheetText("Care sheet", [["Bedtime", "Bath, two books, lights out at 7:30"], ["Food", " "], ["Doctor", "Dr. Example, 555-010-0000"]], "Back by 10"),
    "Care sheet\n\nBack by 10\n\nBEDTIME\nBath, two books, lights out at 7:30\n\nDOCTOR\nDr. Example, 555-010-0000");
  assert.equal(sheetText("Care sheet", [["Food", ""]], ""), "Care sheet");
});
test("an appliance survives being saved and read back", () => {
  const t = { where: "Garage", model: "Example 50 gal", serial: "AB123", installed: "2027-02-10", warranty: "2033-02-10", link: "https://example.com/manual.pdf", notes: "Drain valve is on the left.\nAnode checked." };
  assert.deepEqual(thingParse(thingBody(t)), t);
  assert.equal(thingBody({ where: "Kitchen", notes: "" }), "Where: Kitchen");
  assert.equal(thingBody({}), "");
});
test("lines that aren't one of the known labels stay in the notes", () => {
  const t = thingParse("warranty: until spring 2030\nFilter: 16x25x1\nNote: runs loud");
  assert.equal(t.warranty, "until spring 2030"); assert.equal(isDay(t.warranty), false);
  assert.equal(t.notes, "Filter: 16x25x1\nNote: runs loud");
  assert.equal(thingParse(null).notes, "");
});
test("upkeep dates count on from a day, across month ends", () => {
  assert.equal(addDays("2027-02-04", 0), "2027-02-04");
  assert.equal(addDays("2027-02-04", 30), "2027-03-06");
  assert.equal(addDays("2027-12-31", 1), "2028-01-01");
  assert.equal(isDay("2027-02-04"), true); assert.equal(isDay("Feb 4"), false);
});
test("a school closure covers its weekdays and skips weekends", () => {
  assert.deepEqual(closedDays("2027-09-06", "2027-09-01", "2027-09-30"), ["2027-09-06"]);
  assert.deepEqual(closedDays("2027-12-30 to 2028-01-04", "2027-12-01", "2028-01-31"), ["2027-12-30", "2027-12-31", "2028-01-03", "2028-01-04"]);
  assert.deepEqual(closedDays("2027-12-30 to 2028-01-04", "2028-01-01", "2028-01-03"), ["2028-01-03"]);
});
test("a closure that can't be read is left off the calendar", () => {
  for (const b of ["", "next week", "2027-09-10 to 2027-09-06", "2027-01-01 to 2029-01-01"]) assert.equal(closedSpan(b), null);
});

test("a day of the kid plan survives being saved and read back", () => {
  const v = { drop:"Alex", pick:"Sam", day:"", eve:"Both", school:"", note:"Half day: out at noon" };
  assert.deepEqual(kidParse(kidBody(v)), v);
  assert.equal(kidBody({ drop:" ", note:"two\nlines" }), "Note: two lines");
  assert.equal(kidParse(null).drop, "");
});
test("a day follows the usual week until it has its own entry", () => {
  const usual = "Drop-off: Alex\nPick-up: Sam";
  assert.equal(kidDay(usual).drop, "Alex"); assert.equal(kidDay(usual).own, false);
  const own = kidDay(usual, "Drop-off: Sam"); assert.equal(own.drop, "Sam"); assert.equal(own.pick, ""); assert.equal(own.own, true);
  assert.equal(kidDay(usual, "").drop, "");
});
test("a day with no school needs someone for the daytime", () => {
  const usual = "Drop-off: Alex\nPick-up: Sam\nEvening: Sam", d = kidDay(usual, undefined, "Staff day");
  assert.deepEqual([d.drop, d.pick, d.eve, d.reason, d.need], ["", "", "Sam", "Staff day", true]);
  assert.equal(kidDay(usual, "Daytime: Grandma", "Staff day").need, false);
  assert.equal(kidDay(usual, "School: closed").need, true);
  const open = kidDay(usual, "School: open\nDrop-off: Alex", "Staff day"); assert.deepEqual([open.closed, open.need, open.drop], [false, false, "Alex"]);
  assert.equal(kidDay(usual).need, false);
});
test("the week runs Monday to Friday, and a weekend shows the one ahead", () => {
  assert.deepEqual(kidWeek("2027-01-06"), ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]);
  assert.equal(kidWeek("2027-01-02")[0], "2027-01-04"); assert.equal(kidWeek("2027-01-03")[0], "2027-01-04"); assert.equal(kidWeek("2027-01-01")[0], "2026-12-28");
});
test("bag lists are known by the end of their name", () => {
  for (const n of ["Hospital bag", "School bag ", "Gym Bags", "Summer packing list"]) assert.ok(isBag(n), n);
  for (const n of ["Bag returns", "Packing the kitchen", "Groceries", null]) assert.ok(!isBag(n), String(n));
});
