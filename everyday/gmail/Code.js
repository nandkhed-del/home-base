// Home base: turns emails into to-dos. This runs inside one person's own Gmail as a private Google Apps Script.
// It can read mail but can't change, send or delete any. It sends Home base the sender, the subject and a date, never the email itself.
//
// Fill in these three, save, then choose "start" at the top and press Run.
var HOME_URL = "https://YOUR-PROJECT.supabase.co";
var PUBLIC_KEY = "YOUR-PUBLISHABLE-KEY";
var MY_KEY = "PASTE-YOUR-KEY-HERE";

// ---------- run these by hand ----------
// Checks for mail now and then every hour. Running it again is safe.
function start(){
  if (/YOUR-|PASTE-/.test(HOME_URL + PUBLIC_KEY + MY_KEY)) throw new Error("Fill in the three lines at the top first.");
  stop();
  var p = PropertiesService.getScriptProperties();
  // Emails already starred today stay as they are. Only new stars become to-dos.
  if (!p.getProperty("stars")) p.setProperty("stars", starred().join(","));
  checkMail();
  ScriptApp.newTrigger("checkMail").timeBased().everyHours(1).create();
  console.log("All set. Home base will check this Gmail every hour.");
}
// Turns it off.
function stop(){ ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "checkMail") ScriptApp.deleteTrigger(t); }); }

// ---------- the hourly check ----------
function checkMail(){
  var lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try {
    var p = PropertiesService.getScriptProperties(), began = Date.now(), items = [];
    // The first check looks back a week. Later ones overlap by an hour, and Home base ignores anything it has had before.
    var since = Number(p.getProperty("last")) || began - 7 * 864e5;
    var me = Gmail.Users.getProfile("me").emailAddress, today = isoDay(new Date());
    listIds("in:inbox -from:me -category:promotions -category:social -category:forums after:" + Math.floor((since - 36e5) / 1000), 200).forEach(function (id) {
      var m = readMessage(id), t = trusted(m.auth) && decide(m, today);
      if (t) items.push(finish(t, m, me));
    });
    var stars = starred(), known = (p.getProperty("stars") || "").split(",");
    stars.filter(function (id) { return known.indexOf(id) < 0; }).forEach(function (id) {
      var m = readMessage(id); items = items.filter(function (x) { return x.src !== "gmail:" + id; });
      items.push(finish(fromStar(m, today), m, me));
    });
    // An empty list is sent too: it shows the connection works and keeps the free database awake.
    for (var i = 0; i === 0 || i < items.length; i += 20) send(items.slice(i, i + 20));
    p.setProperty("last", String(began)); p.setProperty("stars", stars.join(","));
    console.log("Checked. " + items.length + " possible to-do" + (items.length === 1 ? "" : "s") + " sent.");
  } finally { lock.releaseLock(); }
}
function send(items){
  var r = UrlFetchApp.fetch(HOME_URL + "/rest/v1/rpc/mail_add", { method:"post", contentType:"application/json", headers:{ apikey: PUBLIC_KEY }, payload: JSON.stringify({ key: MY_KEY, items: items }), muteHttpExceptions:true });
  if (r.getResponseCode() >= 300) throw new Error("Home base didn't accept that (" + r.getResponseCode() + "): " + r.getContentText().slice(0, 200));
}
function starred(){ return listIds("is:starred", 300); }
function listIds(q, max){
  var ids = [], token;
  do {
    var r = Gmail.Users.Messages.list("me", { q:q, maxResults:100, pageToken:token });
    (r.messages || []).forEach(function (m) { ids.push(m.id); }); token = r.nextPageToken;
  } while (token && ids.length < max);
  return ids.slice(0, max);
}
function readMessage(id){
  var m = Gmail.Users.Messages.get("me", id, { format:"full" }), h = {};
  // Google's own check of the sender is the first of these headers, so the first one wins.
  (m.payload.headers || []).forEach(function (x) { var k = x.name.toLowerCase(); if (!(k in h)) h[k] = x.value; });
  return { id:id, from: h.from || "", subject: h.subject || "", auth: h["authentication-results"] || "", text: bodyText(m.payload) || m.snippet || "" };
}
function bodyText(part){
  var plain = "", html = "";
  (function walk(p){
    if (p.filename) return;
    var d = p.body && p.body.data;
    if (d && /^text\/(plain|html)$/.test(p.mimeType)) {
      var s = Utilities.newBlob(typeof d === "string" ? Utilities.base64DecodeWebSafe(d) : d).getDataAsString("UTF-8");
      if (p.mimeType === "text/plain") plain += s + "\n"; else html += s + "\n";
    }
    (p.parts || []).forEach(walk);
  })(part);
  return (plain.trim() || stripHtml(html)).slice(0, 6000);
}
function finish(t, m, me){
  t.src = "gmail:" + m.id;
  t.url = "https://mail.google.com/mail/?authuser=" + encodeURIComponent(me) + "#all/" + m.id;
  t.notes = "From " + m.from + "\nSubject: " + m.subject + (t.warn ? "\nBefore paying, check it's real: use the phone number or website you already know, not a link in the email." : "");
  delete t.warn; return t;
}

// ---------- the rules (plain logic, tested in tests/gmail.test.js) ----------
function stripHtml(s){
  return String(s).replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ").replace(/<(br|\/p|\/div|\/tr|\/h\d|\/li)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&zwnj;|&#8204;|&#847;/gi, " ").replace(/&#0?39;|&rsquo;|&apos;/gi, "'").replace(/&quot;/gi, '"').replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&amp;/gi, "&")
    .replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
// Skips mail that Google couldn't tie to the address it claims to come from, which is how many fake bills look.
function trusted(auth){ return !/\bdmarc=fail/i.test(auth) && /\b(dmarc|dkim|spf)=pass/i.test(auth); }
function pad2(n){ return (n < 10 ? "0" : "") + n; }
function isoDay(d){ return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function senderName(from){
  var m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(from), name = m ? m[1].trim() : "", addr = m ? m[2] : String(from).trim();
  name = name.replace(/\s+via\s+.*$/i, "").replace(/\b(no-?reply|do not reply|notifications?|alerts?|customer (service|care)|billing)\b/gi, "").replace(/^[\s\-:,|]+|[\s\-:,|]+$/g, "");
  if (name && name.indexOf("@") < 0) return name.slice(0, 60);
  var host = (addr.split("@")[1] || addr).split("."); return host.length > 1 ? host[host.length - 2].replace(/^./, function (c) { return c.toUpperCase(); }) : addr;
}
// Every date from today to about a year ahead that the text spells out: [{ date, at (where), time }].
function findDates(text, today){
  var MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" "), out = [], m, ty = Number(today.slice(0, 4)), limit = isoDay(new Date(ty + 1, Number(today.slice(5, 7)) - 1, Number(today.slice(8)) + 5));
  function add(y, mo, d, at, len){
    if (y && y < 100) y += 2000;
    var s, tryY = y || ty; if (mo < 1 || mo > 12 || d < 1 || d > new Date(tryY, mo, 0).getDate()) return;
    s = tryY + "-" + pad2(mo) + "-" + pad2(d);
    // With no year, a date months ago means next year. One just gone is simply past.
    if (!y && s < today && (new Date(today) - new Date(s)) / 864e5 > 60) s = (tryY + 1) + s.slice(4);
    if (s < today || s > limit) return;
    var t = /^[^\n]{0,14}?\b(\d{1,2}(?::\d\d)?\s*[ap]\.?m\b)/i.exec(text.slice(at + len).replace(/^\n/, " "));
    out.push({ date:s, at:at, time: t ? t[1].replace(/\./g, "").replace(/\s*([ap])m/i, function (_, a) { return " " + a.toUpperCase() + "M"; }) : "" });
  }
  var a = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!:)(?:,?\s+(20\d\d))?/gi;
  while ((m = a.exec(text))) add(Number(m[3]) || 0, MON.indexOf(m[1].toLowerCase()) + 1, Number(m[2]), m.index, m[0].length);
  var b = /\b(\d{1,2})\/(\d{1,2})(?:\/(20\d\d|\d\d))?\b(?!\/)/g;
  while ((m = b.exec(text))) if (m[3]) add(Number(m[3]), Number(m[1]), Number(m[2]), m.index, m[0].length);
  var c = /\b(20\d\d)-(\d\d)-(\d\d)\b/g;
  while ((m = c.exec(text))) add(Number(m[1]), Number(m[2]), Number(m[3]), m.index, m[0].length);
  return out.sort(function (x, y) { return x.at - y.at; });
}
// The first date written within a short distance after one of these words.
function dateAfter(text, re, dates){
  var g = new RegExp(re.source, "gi"), m;
  while ((m = g.exec(text))) for (var i = 0; i < dates.length; i++) if (dates[i].at >= m.index && dates[i].at - m.index < 120) return dates[i];
  return null;
}
var HEALTHY = /\b(doctor|dr\.?|dentist|dental|medical|health|clinic|hospital|patient|physician|eye|vision|optometr\w*|cardiolog\w*|dermatolog\w*|therap\w*|lab|imaging|vaccine|prescription|refill|pharmacy|medicare)\b/i;
var TRIP = /\b(flight|airline|hotel|itinerary|cruise|boarding|passport|visa|rental car)\b/i;
function areaFor(s){ return HEALTHY.test(s) ? "Health" : TRIP.test(s) ? "Travel" : /\b(bill|invoice|tax|insurance|bank|payment|statement|renew\w*|dmv|registration|social security)\b/i.test(s) ? "Money & admin" : "Home & help"; }
// Works out whether an email needs a to-do. Returns null for anything it isn't fairly sure about.
function decide(m, today){
  var who = senderName(m.from), sub = m.subject, text = sub + "\n" + m.text, dates = findDates(text, today), d;
  if (/\b(verification|security|one-time|sign-?in|access) code\b|\bpass(word|code)\b|\bsecurity alert\b|\bcancell?(ed|ation)\b|\b(shipped|delivered|out for delivery|order confirm\w*|receipt|survey|feedback|how was your|webinar|newsletter)\b|\d+% off/i.test(sub)) return null;
  // Prescriptions
  if (/\b(prescription|refill|medication|rx)\b/i.test(text)) {
    if (/\bready (for|to) (pick|be picked|collect)|\bready at\b|\b(prescription|refill|order|rx)\b[^.\n]{0,40}\bis ready\b/i.test(text)) return { title:"Pick up prescription: " + who, area:"Health", due:today };
    if (/\b(time to|due (for|to)|ready to|need to)\b[^.\n]{0,20}\brefill|\brefill (reminder|due)\b|\brunning low\b/i.test(text)) { d = dateAfter(text, /refill|due|by/, dates); return { title:"Refill prescription: " + who, area:"Health", due: d ? d.date : today }; }
  }
  // Appointments, only when there's a date to put them on
  if (/\b(appointment|check-?up|office visit|your visit|video visit|reservation)\b/i.test(sub) || /\b(your|upcoming|scheduled|confirm(ed|s)?( your)?) (upcoming |scheduled |next )?(appointment|visit|check-?up)\b/i.test(m.text)) {
    d = dateAfter(text, /appointment|visit|check-?up|reservation|scheduled|when:|date:/, dates);
    if (d) return { title:"Appointment: " + who + (d.time ? ", " + d.time : ""), area: /reservation/i.test(sub) ? areaFor(text) : areaFor(text) === "Health" ? "Health" : "Home & help", due:d.date };
  }
  // Bills. Ones already paid, or paid automatically, are left out.
  if (/\b(payment|amount|balance|bill|minimum|premium|tax(es)?|invoice)\b[^.\n]{0,40}\b(is |now |past )?due\b|\bdue date\b|\b(bill|statement|invoice) is (ready|available|now available)\b|\bpast due\b/i.test(text)
    && !/\b(payment (was |has been )?(received|posted|successful|confirmed|scheduled)|thank(s| you) for your payment|paid in full|auto-?pay (is )?(on|active|enrolled|scheduled)|enrolled in auto-?pay|will be (automatically|auto) (charged|paid|debited|withdrawn)|(no|\$0\.00) (payment|balance|amount)? ?(is )?due)\b/i.test(text)) {
    d = dateAfter(text, /due|pay by/, dates);
    if (d || /\b(bill|statement|invoice|payment|due|premium|tax)\b/i.test(sub)) return { title:"Check bill: " + who, area:"Money & admin", due: d ? d.date : null, both:true, warn:true };
  }
  // Renewals and things about to run out
  if (/\b(expir(es?|ing|ation)|renew(al)?)\b/i.test(sub) && /\b(licen[sc]e|registration|passport|policy|insurance|membership|permit|card|subscription|plan|warranty|visa|id)\b/i.test(text)) {
    d = dateAfter(text, /expir|renew|by|before/, dates);
    if (d) return { title:"Check renewal: " + who, area: areaFor(sub) === "Travel" ? "Travel" : "Money & admin", due:d.date, both:true, warn:true };
  }
  return null;
}
// A starred email always becomes a to-do, named after its subject.
function fromStar(m, today){
  var t = m.subject.replace(/^\s*((re|fwd?)\s*:\s*)+/i, "").trim() || "Email from " + senderName(m.from), text = m.subject + "\n" + m.text, dates = findDates(text, today);
  var d = dateAfter(text, /due|appointment|visit|scheduled|expires|renew|deadline|rsvp|when:|date:|on|by/, dates) || dates[0];
  return { title:t.slice(0, 150), area:areaFor(text.slice(0, 1500)), due: d ? d.date : null };
}

if (typeof module !== "undefined" && module.exports) module.exports = { stripHtml: stripHtml, trusted: trusted, senderName: senderName, findDates: findDates, decide: decide, fromStar: fromStar };
