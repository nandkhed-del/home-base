// Dates and quick add: the parts of Home base that are pure logic, kept apart from the page so they can be tested.
// Run the tests with "npm test" (see tests/quick.test.js).
(function (root) {
const pad = n => String(n).padStart(2,"0");
const iso = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parse = s => { const [y,m,d] = String(s).split("-").map(Number); return new Date(y,(m||1)-1,d||1); };
const today = () => iso(new Date());
const days = s => Math.round((parse(s) - parse(today())) / 864e5);

// The next date for a repeating to-do. It never lands in the past: one ticked off late skips ahead to the next date still to come.
function nextDue(t){
  const base = parse(t.due || today()), day = base.getDate();
  const months = { monthly:1, quarterly:3, semiannual:6, yearly:12 }[t.recur];
  const step = t.recur === "weekly" ? 7 : t.recur === "biweekly" ? 14 : 0;
  if (!months && !step) return iso(base);
  let d = base, n = 0;
  do {
    n++;
    if (step) d = new Date(base.getFullYear(), base.getMonth(), day + step * n);
    else {
      // Keep the same day of the month, or the last day if the month is shorter (Jan 31 -> Feb 28).
      d = new Date(base.getFullYear(), base.getMonth() + months * n, 1);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    }
  } while (days(iso(d)) < 0 && n < 2000);
  return iso(d);
}

// ---------- quick add: "BPG inspection Dec 28", "Aditya call lender tomorrow", "close date Feb 5" ----------
const MON = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
const WDAY = ["sun","mon","tue","wed","thu","fri","sat"];
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const ORD = "(\\d{1,2})(?:st|nd|rd|th)?";
// "3/4 inch plywood" is a size and "2nd birthday" is a count, not dates.
const NOTSIZE = "(?!\\s*-?\\s*(?:inch|in\\b|cups?\\b|tsp|tbsp|teaspoon|tablespoon|miles?\\b|lbs?\\b|oz\\b|of\\b))";
const NOTCOUNT = "(?![/.:\\d])(?!\\s+(?:birthday|anniversary|grade|floor|week|month|year|trimester|time|bed(?:room)?|bath(?:room)?|coat|round|visit|opinion|draft)\\b)";
const LEAD = "(?:\\b(?:due|by|on|for|is|to|now)\\s+)*(?:the\\s+)?";
const AREA_WORDS = [
  ["Moving", /\b(movers?|moving|pack|unpack|boxes|utilities|address)\b/i],
  ["Purchase", /\b(clos(e|ing)|escrow|inspect\w*|lender|loan|mortgage|apprais\w*|walk-?through|title|deposit|realtor|agent|homeowners)\b/i],
  ["Renovation", /\b(contractor|construction|permit|reno\w*|demo|plumb\w*|electric\w*|cabinet\w*|tile|paint\w*|flooring)\b/i],
  ["Baby", /\b(baby|pediatric\w*|ob|ultrasound|crib|hospital bag|diapers?)\b/i],
  ["Eshaan", /\beshaan\b/i],
  ["Money & admin", /\b(tax(es)?|bill|insurance|bank|renew\w*|invoice|irs|dmv|passport)\b/i],
  ["Work handoff", /\b(handoff|leave|ooo)\b/i]
];
// Areas for the everyday layout (see config.js), which has Health and Travel instead of the house and kids tabs.
const EVERYDAY_WORDS = [
  ["Health", /\b(doctor|dr|dentist|dental|medicines?|medications?|prescriptions?|refills?|pharmacy|check-?up|physical|blood test|lab|x-?ray|mri|vaccines?|flu shot|eye exam|glasses|therapy|therapist|cardiolog\w*|dermatolog\w*|medicare)\b/i],
  ["Travel", /\b(flights?|hotel|airport|trip|travel|passports?|visas?|luggage|suitcase|itinerary|cruise|rental car|boarding)\b/i],
  ["Money & admin", /\b(tax(es)?|bills?|insurance|bank|renew\w*|invoice|irs|dmv|social security)\b/i]
];
function future(y, m, d, yearGiven){
  let dt = new Date(y, m, d);
  if (dt.getMonth() !== m) return null;
  if (!yearGiven && days(iso(dt)) < -7) dt = new Date(y + 1, m, d);
  return iso(dt);
}
// Returns { date, rest } with the date words taken out of the text, or null.
function readDate(text){
  const now = new Date(), Y = now.getFullYear(), tries = [
    [new RegExp(LEAD + "(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b", "i"), m => future(+m[1], +m[2]-1, +m[3], true)],
    [new RegExp(LEAD + "(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\b" + NOTSIZE, "i"), m => future(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : Y, +m[1]-1, +m[2], !!m[3])],
    [new RegExp(LEAD + MONTH_RE + "\\s+" + ORD + "(?:,?\\s+(\\d{4}))?\\b", "i"), m => future(m[3] ? +m[3] : Y, MON.indexOf(m[1].slice(0,3).toLowerCase()), +m[2], !!m[3])],
    [new RegExp(LEAD + ORD + "\\s+(?:of\\s+)?" + MONTH_RE + "(?:,?\\s+(\\d{4}))?\\b", "i"), m => future(m[3] ? +m[3] : Y, MON.indexOf(m[2].slice(0,3).toLowerCase()), +m[1], !!m[3])],
    [new RegExp(LEAD + "\\b(today|tonight)\\b", "i"), () => today()],
    [new RegExp(LEAD + "\\btomorrow\\b", "i"), () => { const d = new Date(); d.setDate(d.getDate()+1); return iso(d); }],
    [new RegExp(LEAD + "\\bin\\s+(\\d+)\\s+(day|week|month)s?\\b", "i"), m => { const d = new Date(), n = +m[1]; if (m[2][0] === "m") d.setMonth(d.getMonth()+n); else d.setDate(d.getDate() + n * (m[2][0] === "w" ? 7 : 1)); return iso(d); }],
    [new RegExp(LEAD + "\\b(next\\s+)?(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?\\b", "i"), m => { const d = new Date(), w = WDAY.indexOf(m[2].slice(0,3).toLowerCase()); let n = (w - d.getDay() + 7) % 7 || 7; if (m[1] && n < 7) n += 7; d.setDate(d.getDate()+n); return iso(d); }],
    [new RegExp(LEAD + "\\bthe\\s+" + ORD + "\\b" + NOTCOUNT + "|\\b(?:on|by)\\s+the\\s+" + ORD + "\\b" + NOTCOUNT + "|\\b(\\d{1,2})(?:st|nd|rd|th)\\b" + NOTCOUNT, "i"), m => { const day = +(m[1] || m[2] || m[3]); const d = new Date(Y, now.getMonth(), day); if (d.getDate() !== day) return null; if (days(iso(d)) < 0) d.setMonth(d.getMonth() + 1); return d.getDate() === day ? iso(d) : null; }]
  ];
  for (const [re, fn] of tries) {
    const m = text.match(re); if (!m) continue;
    const date = fn(m); if (!date) continue;
    const rest = (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)).replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "");
    return { date, rest };
  }
  return null;
}
// The six (or fewer) weeks a month calendar shows, Sunday first, as dates.
function monthDays(y, m){
  const first = new Date(y, m, 1), last = new Date(y, m + 1, 0), n = first.getDay() + last.getDate();
  return Array.from({ length: Math.ceil(n / 7) * 7 }, (_, i) => iso(new Date(y, m, 1 - first.getDay() + i)));
}
// Dates between two days when a repeating to-do comes round again, after the one it's due on now.
function repeatsIn(t, from, to){
  const months = { monthly:1, quarterly:3, semiannual:6, yearly:12 }[t.recur], step = { weekly:7, biweekly:14 }[t.recur], out = [];
  if (!t.due || (!months && !step)) return out;
  const b = parse(t.due), day = b.getDate();
  for (let n = 1; n < 3000; n++) {
    let d;
    if (step) d = new Date(b.getFullYear(), b.getMonth(), day + step * n);
    else { d = new Date(b.getFullYear(), b.getMonth() + months * n, 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
    const s = iso(d); if (s > to) break;
    if (s >= from) out.push(s);
  }
  return out;
}
const stem = w => w.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4);
const SKIP = new Set(["date","day","the","of","to","is","now","move","chan","set","upda","push","our","my"]);
// "close date Feb 5" or "move closing to Feb 5" changes a big date whose name has every word you typed.
function matchBigDate(rest, dates){
  const words = rest.replace(/^(move|change|set|update|push|reschedule)\s+/i, "").split(/[\s-]+/).filter(Boolean);
  const key = words.map(stem).filter(w => w.length >= 2 && !SKIP.has(w));
  if (!key.length || words.length > 4) return null;
  const hits = (dates || []).filter(d => { const lw = d.label.split(/[\s-]+/).map(stem); return key.every(k => lw.some(w => w.startsWith(k) || k.startsWith(w) && w.length >= 3)); });
  return hits.length === 1 ? hits[0] : null;
}
// Works out what pressing Add will do with the typed words.
function quick(text, dates, who, areas = AREA_WORDS){
  const out = { title: text.trim() };
  const d = readDate(out.title);
  if (d) {
    const big = matchBigDate(d.rest, dates);
    if (big) return { big, date: d.date };
    out.due = d.date; out.title = d.rest || out.title;
  }
  const name = (who || []).find(n => new RegExp("^" + n + "\\b[:,]?\\s+|\\s+(?:for|by)\\s+" + n + "\\b", "i").test(out.title));
  if (name) { out.owner = name; out.title = out.title.replace(new RegExp("^" + name + "\\b[:,]?\\s+|\\s+(?:for|by)\\s+" + name + "\\b", "i"), " ").trim(); }
  const ar = areas.find(([, re]) => re.test(out.title));
  if (ar) out.area = ar[0];
  out.title = out.title.charAt(0).toUpperCase() + out.title.slice(1);
  return out;
}

// An address as it goes on an envelope: "12 Elm St, Apt 3, Springfield, IL 62701" becomes the street and then the city line.
// Anything that doesn't end in a state and zip is left on one line.
function addressLines(a){
  const s = String(a || "").split(/\s*\n\s*/).map(x => x.trim().replace(/,$/, "")).filter(Boolean).join(", ");
  const m = /^(.+?),\s*([^,]+,?\s+[A-Z]{2}\.?,?\s+\d{5}(?:-\d{4})?)$/i.exec(s);
  return m ? [m[1], m[2]] : s ? [s] : [];
}

// ---------- groceries ----------
// The part of the shop an item is in, worked out from its name, so the list reads in the order you walk the aisles.
const AISLES = ["Produce","Bakery","Dairy and eggs","Meat and fish","Frozen","Pantry","Drinks","Household","Baby","Other"];
const AISLE_WORDS = [
  ["Baby", /\b(diapers?|nappies|wipes|formula|pacifiers?|baby (food|cereal|wash|lotion|shampoo|oil|powder|snacks?))\b/i],
  ["Household", /\b(paper towels?|toilet paper|tissues?|detergent|soap|shampoo|conditioner|toothpaste|toothbrush(es)?|floss|deodorant|sunscreen|lotion|razors?|trash bags?|bin bags?|foil|cling (wrap|film)|plastic wrap|parchment|sponges?|bleach|cleaner|batteries|light ?bulbs?|napkins|laundry|dishwasher (tablets?|pods?)|band-?aids?|vitamins?|candles?)\b/i],
  ["Frozen", /\b(frozen|ice cream|popsicles?|ice)\b/i],
  ["Drinks", /\b(juice|soda|seltzer|sparkling water|water|coffee|tea|chai|beer|wine|kombucha|lemonade)\b/i],
  // Things made from fruit, vegetables, milk or meat that sit on a shelf.
  ["Pantry", /\b(sauce|paste|chips|crisps|broth|stock|powder|flakes|canned|can of|tin of|dried|starch|soup|ketchup|salsa|jam|jelly|(peanut|almond|nut|cashew) butter|coconut milk)\b/i],
  ["Dairy and eggs", /\b(milk|buttermilk|eggs?|butter|ghee|cheese|paneer|yogh?urt|curd|dahi|cream|half and half|creamer|tofu)\b/i],
  ["Meat and fish", /\b(chicken|beef|pork|lamb|turkey|bacon|sausages?|ham|steak|mince|salmon|fish|shrimp|prawns?|tuna|cod|tilapia|hot dogs?|deli meat)\b/i],
  ["Bakery", /\b(bread|bagels?|buns?|rolls?|tortillas?|naan|rotis?|chapati|pita|croissants?|muffins?|cake|baguette)\b/i],
  ["Produce", /\b(apples?|bananas?|oranges?|lemons?|limes?|grapes?|berries|strawberries|blueberries|raspberries|mango(e?s)?|melons?|watermelon|pears?|peach(es)?|plums?|cherries|pineapple|kiwis?|avocados?|tomato(es)?|potato(es)?|onions?|garlic|ginger|carrots?|celery|cucumbers?|lettuce|spinach|kale|salad|broccoli|cauliflower|cabbage|peppers?|chill?i(es)?|jalape\w+|zucchini|squash|eggplant|okra|peas|green beans|corn|mushrooms?|cilantro|coriander|parsley|basil|mint|herbs|scallions?|leeks?|beets?|radish(es)?|sweet potato(es)?|fruit|vegetables?|veg)\b/i],
  ["Pantry", /\b(rice|pasta|noodles|spaghetti|flour|atta|sugar|salt|pepper|oil|vinegar|spices?|masala|turmeric|cumin|dal|lentils?|beans|chickpeas|oats|oatmeal|cereal|granola|crackers|cookies|biscuits|chocolate|candy|snacks?|nuts|almonds|cashews|peanuts|raisins|honey|syrup|mayo(nnaise)?|mustard|soy|yeast|baking|quinoa|couscous|popcorn|pickles?|olives|bars?)\b/i]
];
function aisle(name){ const hit = AISLE_WORDS.find(([, re]) => re.test(String(name || ""))); return hit ? hit[0] : "Other"; }
// "milk, eggs and bread" typed in one go: one item per comma or line, each named once.
function groceryItems(text){
  const seen = new Set(), out = [];
  for (const x of String(text || "").split(/[,\n;]+/)) {
    const n = x.replace(/\s+/g, " ").trim(), k = n.toLowerCase();
    if (!n || seen.has(k)) continue; seen.add(k); out.push(n.charAt(0).toUpperCase() + n.slice(1));
  }
  return out;
}

// ---------- care sheet ----------
// The filled-in lines as a plain message to text or email. Lines left empty are left out.
function sheetText(title, lines, first){
  const parts = [title]; if (first && first.trim()) parts.push(first.trim());
  for (const [label, body] of lines) if (body && body.trim()) parts.push(label.toUpperCase() + "\n" + body.trim());
  return parts.join("\n\n");
}

// ---------- house file ----------
// An appliance is kept as plain "Label: value" lines, so it still reads sensibly anywhere else it's shown. Other lines are notes.
const THING_KEYS = [["where","Where"],["model","Model"],["serial","Serial"],["installed","Installed"],["warranty","Warranty"],["link","Link"]];
function thingParse(body){
  const out = { where:"", model:"", serial:"", installed:"", warranty:"", link:"", notes:"" }, notes = [];
  for (const l of String(body || "").split("\n")) {
    const m = /^([A-Za-z]+):\s*(.*)$/.exec(l), k = m && THING_KEYS.find(([, label]) => label.toLowerCase() === m[1].toLowerCase());
    if (k && !out[k[0]]) out[k[0]] = m[2].trim(); else notes.push(l);
  }
  out.notes = notes.join("\n").trim();
  return out;
}
function thingBody(t){
  const one = v => String(v || "").replace(/\s*\n\s*/g, " ").trim();
  return [...THING_KEYS.filter(([k]) => one(t[k])).map(([k, label]) => label + ": " + one(t[k])), String(t.notes || "").trim()].filter(Boolean).join("\n");
}
// ---------- items to buy ----------
// An item is two saved rows: what the family typed ("want:<id>") and what the price check found ("wantp:<id>"),
// so a price check never overwrites an edit. Both are JSON; anything unreadable counts as empty.
function wantParse(body){ try { const o = JSON.parse(body || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch { return {}; } }
const price = v => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/[$,\s]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
// What a store really costs once card cash back ("back", a percent) is taken off.
const afterBack = s => { const p = price(s.p), b = Number(s.back); return p === null ? null : b > 0 && b < 100 ? Math.round(p * (100 - b)) / 100 : p; };
// Stores cheapest first after cash back; ones that are sold out, then ones with no price to show, go last.
function wantStores(found){
  const rank = s => price(s.p) === null ? 2 : s.ok === false ? 1 : 0;
  return (Array.isArray(found.stores) ? found.stores : []).filter(s => s && s.s).sort((a, b) => rank(a) - rank(b) || (afterBack(a) ?? 0) - (afterBack(b) ?? 0));
}
// The best store is the cheapest after cash back. A sale goes by shelf prices, like the usual price it's compared with:
// 10% or more under the usual one, or at the price the family said to watch for.
function wantDeal(want, found){
  const open = wantStores(found).filter(s => s.ok !== false && price(s.p) !== null), best = open[0]; if (!best) return { best:null, sale:false, off:0 };
  const p = Math.min(...open.map(s => price(s.p))), usual = price(found.usual), target = price(want.target), off = usual && p < usual ? Math.round((1 - p / usual) * 100) : 0;
  return { best:{ ...best, p: price(best.p), net: afterBack(best) }, off, hit: !!target && p <= target, sale: (!!target && p <= target) || (!!usual && p <= usual * 0.9) };
}
// Items with the same category sit together, A to Z; ones with no category come last. A category is either options for
// the same thing (the price check has found details to compare them by: cheapest first) or just a section, such as Baby.
function wantGroups(list){
  const by = new Map(), net = w => wantDeal(w, w.found || {}).best?.net ?? Infinity;
  for (const w of list) { const cat = String(w.cat || "").trim(), k = cat.toLowerCase(); if (!by.has(k)) by.set(k, { cat, on:[], out:[] }); by.get(k)[cat && w.out ? "out" : "on"].push(w); }
  for (const g of by.values()) if ((g.choose = !!g.cat && [...g.on, ...g.out].some(w => wantSpecs([w]).length))) g.on.sort((a, b) => { const x = net(a), y = net(b); return x === y ? 0 : x - y; });
  return [...by.values()].sort((a, b) => !a.cat - !b.cat || a.cat.localeCompare(b.cat));
}
// The side by side table: one row per detail that any option has, e.g. { label:"Battery", values:["2 hours", ""] }.
function wantSpecs(list){
  const rows = new Map();
  list.forEach((w, i) => { for (const x of Array.isArray(w.found?.specs) ? w.found.specs : []) {
    if (!Array.isArray(x) || !x[0] || x[1] === undefined || x[1] === null) continue;
    const k = String(x[0]).trim().toLowerCase(); if (!rows.has(k)) rows.set(k, { label:String(x[0]).trim(), values:list.map(() => "") }); rows.get(k).values[i] = String(x[1]);
  } });
  return [...rows.values()];
}
// What was typed or pasted: a link (with or without words around it), or just a name.
function wantTyped(text){
  const t = String(text || "").replace(/\s+/g, " ").trim(), m = /https?:\/\/\S+/i.exec(t);
  if (m) return { link: m[0].replace(/^http:/i, "https:"), name: t.replace(m[0], " ").replace(/\s+/g, " ").trim() };
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*$/i.test(t)) return { link:"https://" + t, name:"" };
  return { link:"", name:t };
}
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };

// ---------- school closures ----------
// A closure is kept as "2027-01-04" or "2027-01-04 to 2027-01-08". Returns its first and last day, or null if it can't be read.
function closedSpan(body){
  const m = /^\s*(\d{4}-\d{2}-\d{2})(?:\s+to\s+(\d{4}-\d{2}-\d{2}))?\s*$/.exec(String(body || "")), to = m && (m[2] || m[1]);
  return m && to >= m[1] && days(to) - days(m[1]) <= 120 ? [m[1], to] : null;
}
// The school days (Monday to Friday) it covers between two days.
function closedDays(body, from, to){
  const s = closedSpan(body), out = []; if (!s) return out;
  for (let d = s[0]; d <= s[1]; d = addDays(d, 1)) if (d >= from && d <= to && parse(d).getDay() % 6) out.push(d);
  return out;
}

// ---------- who has the older child ----------
// A day is kept as "Label: value" lines: "Drop-off: Alex". There is one for each weekday of the usual week, and one for
// any date that is different. "School" is only there when a day differs from the school calendar.
const KSLOTS = [["drop","Drop-off"],["pick","Pick-up"],["day","Daytime"],["eve","Evening"]];
const KLINES = [...KSLOTS, ["school","School"], ["note","Note"]];
function kidParse(body){
  const v = Object.fromEntries(KLINES.map(([k]) => [k, ""]));
  for (const l of String(body || "").split("\n")) { const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(l), k = m && KLINES.find(x => x[1].toLowerCase() === m[1].toLowerCase()); if (k) v[k[0]] = m[2]; }
  return v;
}
const kidBody = v => KLINES.map(([k, label]) => [label, String(v[k] || "").replace(/\s+/g, " ").trim()]).filter(([, x]) => x).map(([label, x]) => `${label}: ${x}`).join("\n");
// What a day looks like: its own entry if it has one, otherwise the usual one. off is the school calendar's reason for
// being closed. With no school there is no drop-off or pick-up, and someone has to be down for the daytime.
function kidDay(usual, own, off){
  const has = own !== null && own !== undefined, v = kidParse(has ? own : usual), closed = v.school === "closed" || (!!off && v.school !== "open");
  return { ...v, ...(closed ? { drop:"", pick:"" } : {}), own: has, closed, reason: closed ? off || "" : "", need: closed && !v.day };
}
// Monday to Friday of a date's week. At the weekend that's the week ahead.
function kidWeek(date){ const w = parse(date).getDay(), mon = addDays(date, w === 0 ? 1 : w === 6 ? 2 : 1 - w); return [0, 1, 2, 3, 4].map(n => addDays(mon, n)); }
// Lists to pack again and again: "School bag", "Packing list".
const isBag = name => /\bbags?$|\bpacking list$/i.test(String(name || "").trim());

const api = { addressLines, pad, iso, parse, today, days, nextDue, readDate, matchBigDate, quick, EVERYDAY_WORDS, monthDays, repeatsIn, AISLES, aisle, groceryItems, sheetText, thingParse, thingBody, wantParse, wantStores, wantDeal, wantGroups, wantSpecs, wantTyped, price, afterBack, isDay, addDays, closedSpan, closedDays, KSLOTS, kidParse, kidBody, kidDay, kidWeek, isBag };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HBQ = api;
})(typeof self !== "undefined" ? self : this);
