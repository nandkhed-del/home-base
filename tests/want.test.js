// Tests for the Items to buy logic in quick.js. Run with: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { wantParse, wantStores, wantDeal, wantGroups, wantSpecs, wantTyped } = require("../quick.js");
const found = { usual:100, stores:[{ s:"A", p:95 }, { s:"B", p:70, ok:false }, { s:"C" }, { s:"D", p:"$92.50" }] };

test("stores run cheapest first, with sold out and unpriced ones last", () => {
  assert.deepEqual(wantStores(found).map(s => s.s), ["D", "A", "B", "C"]);
  assert.deepEqual(wantStores({}), []);
});
test("a sale is 10% under the usual price, and a sold out store doesn't count", () => {
  assert.equal(wantDeal({}, found).best.p, 92.5); assert.equal(wantDeal({}, found).sale, false);
  const d = wantDeal({}, { usual:100, stores:[{ s:"A", p:90 }] }); assert.equal(d.sale, true); assert.equal(d.off, 10);
  assert.equal(wantDeal({}, { stores:[{ s:"A", p:5 }] }).sale, false);
  assert.equal(wantDeal({}, {}).best, null);
});
test("the price you're waiting for counts as a sale whatever the usual price is", () => {
  assert.equal(wantDeal({ target:95 }, found).hit, true); assert.equal(wantDeal({ target:95 }, found).sale, true);
  assert.equal(wantDeal({ target:"" }, found).sale, false);
});
test("a link, a link with words, or just a name can be added", () => {
  assert.deepEqual(wantTyped(" https://shop.example.com/p/1?x=2 "), { link:"https://shop.example.com/p/1?x=2", name:"" });
  assert.deepEqual(wantTyped("Blue rug https://shop.example.com/rug"), { link:"https://shop.example.com/rug", name:"Blue rug" });
  assert.deepEqual(wantTyped("shop.example.com/rug"), { link:"https://shop.example.com/rug", name:"" });
  assert.deepEqual(wantTyped("14-inch mower, 40V"), { link:"", name:"14-inch mower, 40V" });
});
test("a damaged row reads as empty", () => { assert.deepEqual(wantParse("oops"), {}); assert.deepEqual(wantParse("[1]"), {}); assert.deepEqual(wantParse(null), {}); });
test("cash back decides the best store, and shelf prices decide a sale", () => {
  const f = { usual:100, stores:[{ s:"A", p:97 }, { s:"B", p:100, back:5 }, { s:"C", p:99, back:"x" }] }, d = wantDeal({}, f);
  assert.deepEqual(wantStores(f).map(s => s.s), ["B", "A", "C"]);
  assert.equal(d.best.p, 100); assert.equal(d.best.net, 95); assert.equal(d.sale, false); assert.equal(d.off, 3);
});
test("options group by category, cheapest first, with ruled-out ones apart and loose items last", () => {
  const w = (id, cat, p, out) => ({ id, cat, out, found:{ specs:[["Size", "10"]], ...(p ? { stores:[{ s:"A", p }] } : {}) } });
  const g = wantGroups([w(1, ""), w(2, "Robot vacuum", 500), w(3, "robot vacuum ", 300), w(4, "Robot vacuum"), w(5, "Robot vacuum", 100, true), w(6, "Chairs", 50), w(7, "", 5, true)]);
  assert.deepEqual(g.map(x => [x.cat, x.on.map(y => y.id), x.out.map(y => y.id)]), [["Chairs", [6], []], ["Robot vacuum", [3, 2, 4], [5]], ["", [1, 7], []]]);
});
test("the comparison lines up the same detail across options", () => {
  const l = [{ found:{ specs:[["Battery", "2 hours"], ["Mop", "Yes"]] } }, { found:{ specs:[["battery", "3 hours"], "junk"] } }, {}];
  assert.deepEqual(wantSpecs(l), [{ label:"Battery", values:["2 hours", "3 hours", ""] }, { label:"Mop", values:["Yes", "", ""] }]);
});
test("a section of different things keeps its order and isn't compared", () => {
  const w = (id, p) => ({ id, cat:"Baby", found:{ stores:[{ s:"A", p }] } }), [g] = wantGroups([w(1, 300), w(2, 50)]);
  assert.equal(g.choose, false); assert.deepEqual(g.on.map(x => x.id), [1, 2]);
});
