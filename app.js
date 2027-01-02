// Home base — shared family to-dos, inbox, checklists and the new house, backed by Supabase.
{
// Every to-do and checklist belongs to one area, and every area is a section in the app (see SECTIONS).
// config.js can ask for the "everyday" layout: a second household's copy, with Health and Travel instead of the house and kids tabs.
const EVERYDAY = (window.HOME_CONFIG || {}).layout === "everyday";
const AREAS = EVERYDAY ? [["Home & help","#47735e"],["Money & admin","#6d6796"],["Health","#9c5566"],["Travel","#3f7491"]]
  : [["Purchase","#3f7491"],["Moving","#35777a"],["Renovation","#80633f"],["Eshaan","#9a6032"],["Baby","#9c5566"],["Home & help","#47735e"],["Money & admin","#6d6796"],["Work handoff","#5f6a70"]];
// In the everyday layout the names come from the members table (see setPeople), so they are never in this file.
let WHO = EVERYDAY ? ["Both"] : ["Both","Nandini","Aditya"];
const RECUR = {"":"One-time",weekly:"Weekly",biweekly:"Every 2 weeks",monthly:"Monthly",quarterly:"Every 3 months",semiannual:"Every 6 months",yearly:"Yearly"};

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const { pad, iso, parse, today, days, nextDue, addressLines, monthDays, repeatsIn, AISLES, aisle, groceryItems, sheetText, thingParse, thingBody, wantParse, wantStores, wantDeal, wantGroups, wantSpecs, wantTyped, price, afterBack, isDay, addDays, closedSpan, closedDays, KSLOTS, kidParse, kidBody, kidDay, kidWeek, isBag } = window.HBQ;
const fmt = s => { const d = parse(s); return d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? {month:"short",day:"numeric"} : {month:"short",day:"numeric",year:"numeric"}); };
const col = a => (AREAS.find(x => x[0] === a) || ["","#888"])[1];
const opts = (list, sel) => list.map(v => `<option${v===sel?" selected":""}>${esc(v)}</option>`).join("");
const ropts = sel => Object.entries(RECUR).map(([v,l]) => `<option value="${v}"${v===(sel||"")?" selected":""}>${l}</option>`).join("");

const cfg = window.HOME_CONFIG || {};
if (!cfg.url || cfg.url.includes("YOUR-PROJECT")) {
  document.body.innerHTML = '<p style="padding:24px;font:16px system-ui">Add your Supabase URL and key to config.js to finish setup.</p>';
  throw new Error("config missing");
}
const sb = window.supabase.createClient(cfg.url, cfg.anonKey);

const S = { stage:[], links:[], editingNotes:false, bids:[], lines:[], docs:[], rview:"todo-purchase", openBid:null, tasks:[], dates:[], inbox:[], who:"All", view:"board", hh:"Home & help", openLists:new Set(), open:null, converting:null, newLists:[], boxes:[], boxesMissing:false, openBox:null, bxq:"", bxroom:"All", jump:null, bxmode:"boxes", gifts:[], members:[], giftsMissing:false, me:"", occs:[], oc:null, ockind:"holiday", kid:"Baby", planEdit:null, healthEdit:null, cal:false, calDay:null, calMonth:null, contacts:[], contactsMissing:false, openContact:null, ctq:"", ctgrp:"All", buys:[], buysMissing:false, openBuy:null, bystat:"All", gopen:null, gstat:null, ggrp:"All", gyear:null, gyearFor:null, editDate:null, cachedAt:null, bkFile:null };
let pending = false, undoFn = null, tt = null, reloadT = null, chan = null;

// ---------- helpers ----------
function status(msg, warn){ $("status").textContent = msg || ""; $("status").classList.toggle("warn", !!(msg && warn)); }
// A change that didn't reach the database: say so in the pop-up (it shows wherever you've scrolled to),
// then reload so the screen goes back to what was really saved.
function fail(e){
  console.error(e); status("");
  failAt = 0; toast(navigator.onLine === false ? "You're offline, so that didn't save." : "That didn't save. Check your connection and try again."); failAt = Date.now();
  if (started) { clearTimeout(reloadT); reloadT = setTimeout(loadAll, 300); }
}
async function run(q){
  let r; try { r = await q; } catch (e) { r = { error: e }; }
  if (r.error) { fail(r.error); return null; }
  return r.data ?? true;
}

// ---------- the copy kept on this phone ----------
// Each successful load is saved on the phone, so the app opens straight away and still shows everything
// (the delivery plan and contacts above all) with no signal. It only ever holds what this person was allowed to load.
// Two copies of the app at one web address share the phone's storage, so each keeps its own.
const CACHE_KEY = EVERYDAY ? "hb-cache-everyday" : "hb-cache", WHO_KEY = EVERYDAY ? "hb-who-everyday" : "hb-who", CAL_KEY = EVERYDAY ? "hb-cal-everyday" : "hb-cal", BACKUP_KEY = EVERYDAY ? "hb-backup-everyday" : "hb-backup";
const CACHED = ["tasks","dates","inbox","bids","lines","docs","links","boxes","gifts","members","occs","contacts","buys","boxesMissing","giftsMissing","contactsMissing","buysMissing"];
function clearCache(){ try { localStorage.removeItem(CACHE_KEY); } catch {} }
function saveCache(){
  try { const d = {}; for (const k of CACHED) d[k] = S[k]; localStorage.setItem(CACHE_KEY, JSON.stringify({ me: S.me, at: Date.now(), d })); }
  catch { clearCache(); }
}
function readCache(me){
  try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); return c && c.d && c.me && (!me || c.me === me) ? c : null; } catch { return null; }
}
function useCache(c){ for (const k of CACHED) if (k in c.d) S[k] = c.d[k]; S.me = c.me; S.cachedAt = c.at; }
function offlineNote(){
  const when = S.cachedAt && new Date(S.cachedAt).toLocaleString(undefined, { month:"short", day:"numeric", hour:"numeric", minute:"2-digit" });
  status(when ? `No connection. Showing what this phone saved on ${when}. Changes won't save until you're back online.` : "Couldn't load. Check your connection and try again.", true);
}
// A "that didn't save" message stays up: the "Done" or "Deleted" that would follow it is dropped.
let failAt = 0;
function toast(msg, fn, label){ if (Date.now() - failAt < 4000) return; $("tm").textContent = msg; undoFn = fn; $("undo").textContent = label || "Undo"; $("undo").hidden = !fn; $("toast").hidden = false; clearTimeout(tt); tt = setTimeout(() => { $("toast").hidden = true; undoFn = null; }, 6000); }
$("undo").addEventListener("click", () => { if (undoFn) undoFn(); undoFn = null; $("toast").hidden = true; });
function editing(){ const a = document.activeElement; return a && a.closest && a.closest(".edit,.conv,.bid,#pform,.fdadd,.ocf"); }
document.addEventListener("focusout", () => setTimeout(() => { if (pending && !editing()) renderAll(); }, 0));

// ---------- sign in ----------
let pendingEmail = "";
$("lf").addEventListener("submit", async e => {
  e.preventDefault(); pendingEmail = $("le").value.trim().toLowerCase();
  $("lmsg").textContent = "Sending…";
  const { error } = await sb.auth.signInWithOtp({ email: pendingEmail, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
  if (error) { $("lmsg").textContent = error.message; return; }
  $("lf").hidden = true; $("cf").hidden = false; $("lc").focus();
  $("lmsg").textContent = "Check your email. Tap Sign in there, or copy the Sign in link and paste it here.";
});
$("cf").addEventListener("submit", async e => {
  e.preventDefault();
  const v = $("lc").value.trim(); let res;
  if (/^https?:/i.test(v)) {
    // A pasted sign-in link: read its one-time token so the home-screen app can sign in too.
    let u; try { u = new URL(v); } catch { $("lmsg").textContent = "That link didn't look right."; return; }
    const th = u.searchParams.get("token_hash") || u.searchParams.get("token");
    const ty = u.searchParams.get("type") || "magiclink";
    res = await sb.auth.verifyOtp({ token_hash: th, type: ty === "signup" ? "signup" : ty === "email" ? "email" : "magiclink" });
  } else res = await sb.auth.verifyOtp({ email: pendingEmail, token: v, type: "email" });
  const { error } = res;
  if (error) { $("lmsg").textContent = "That didn't work. Links expire in an hour and work once, so send a new one."; return; }
});
$("gsign").addEventListener("click", async () => {
  $("lmsg").textContent = "Opening Google…";
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } });
  if (error) $("lmsg").textContent = error.message;
});
$("out").addEventListener("click", () => { if (confirm("Sign out of Home base on this phone?")) { clearCache(); sb.auth.signOut(); } });

$("nmout").addEventListener("click", () => { clearCache(); sb.auth.signOut(); });
$("nmtry").addEventListener("click", () => loadAll());

sb.auth.onAuthStateChange((ev, session) => {
  if (session) { start(session); return; }
  // With no signal the sign-in can't be renewed. Show the copy saved on this phone rather than the sign-in page.
  const c = ev !== "SIGNED_OUT" && !started && readCache();
  if (c) { startOffline(c); return; }
  if (ev === "SIGNED_OUT") clearCache();
  showLogin();
});
function startOffline(c){
  useCache(c); $("login").hidden = true; $("app").hidden = false;
  renderAll(); offlineNote(); resume();
}
// Back online (or the app was reopened): pick the sign-in back up. If it has really ended, go to the sign-in page.
async function resume(){
  if (started) { loadAll(); return; }
  if ($("app").hidden) return;
  let r; try { r = await sb.auth.getSession(); } catch (e) { r = { error: e }; }
  if (r.data?.session) start(r.data.session); else if (!r.error) { clearCache(); showLogin(); }
}
addEventListener("online", resume);
function showLogin(){ started = false; $("nomem").hidden = true; if (chan) { sb.removeChannel(chan); chan = null; } $("app").hidden = true; $("login").hidden = false; $("lf").hidden = false; $("cf").hidden = true; $("lmsg").textContent = ""; }

let started = false;
async function start(session){
  if (started) return; started = true;
  S.me = String(session.user.email || "").toLowerCase();
  $("login").hidden = true; $("app").hidden = false;
  $("whoami").textContent = "Signed in as " + S.me;
  // Open on the copy saved on this phone, then bring in anything newer.
  const c = readCache(S.me);
  if (c) { useCache(c); renderAll(); } else { clearCache(); status("Loading…"); }
  await loadAll();
  if (!chan) chan = sb.channel("home")
    .on("postgres_changes", { event:"*", schema:"public" }, () => { clearTimeout(reloadT); reloadT = setTimeout(loadAll, 300); })
    .subscribe();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) resume(); });

async function loadAll(){
  let res;
  try { res = await Promise.all([
    sb.from("tasks").select("*"), sb.from("dates").select("*"),
    sb.from("inbox").select("*").order("created_at",{ascending:false}),
    sb.from("bids").select("*").order("created_at"), sb.from("bid_lines").select("*"), sb.from("docs").select("*"),
    sb.from("links").select("*")
  ]); } catch (e) { res = [{ error: e }]; }
  const bad = res.find(r => r.error);
  if (bad) {
    // No signal (or the load failed): fall back to the copy saved on this phone, which also undoes anything that didn't save.
    console.error(bad.error);
    const c = readCache(S.me); if (c) { useCache(c); renderAll(); takeJump(); }
    offlineNote(); return;
  }
  [S.tasks, S.dates, S.inbox, S.bids, S.lines, S.docs, S.links] = res.map(r => r.data);
  // "Move" was split into Purchase and Moving. Anything still saved as Move shows under Moving.
  for (const t of S.tasks) if (t.area === "Move") t.area = "Moving";
  // Boxes load on their own, so the rest of the app keeps working before the boxes table is set up.
  const bx = await sb.from("boxes").select("*").order("num");
  S.boxesMissing = !!bx.error; S.boxes = bx.data || [];
  if (bx.error) console.warn(bx.error);
  // Holidays too. The database leaves out any gift that is a surprise for whoever is signed in.
  const [gf, mb, oc] = await Promise.all([sb.from("gifts").select("*"), sb.from("members").select("*"), sb.from("occasions").select("*")]);
  S.giftsMissing = !!gf.error || !!oc.error; S.gifts = gf.data || []; S.members = mb.data || []; S.occs = oc.data || [];
  if (gf.error || oc.error) console.warn(gf.error || oc.error);
  const [ct, by] = await Promise.all([sb.from("contacts").select("*"), sb.from("purchases").select("*")]);
  S.contactsMissing = !!ct.error; S.contacts = ct.data || []; S.buysMissing = !!by.error; S.buys = by.data || [];
  if (ct.error || by.error) console.warn(ct.error || by.error);
  // Signed in but not on the list: the database sent nothing, so show that instead of an empty app.
  if (!mb.error && !S.members.length) { clearCache(); status(""); $("nmwho").textContent = S.me; $("app").hidden = true; $("nomem").hidden = false; return; }
  $("nomem").hidden = true; $("app").hidden = false;
  // Keep this load on the phone, unless part of it failed and an earlier full copy is already there.
  S.cachedAt = null;
  if (![bx, gf, mb, oc, ct, by].some(r => r.error) || !readCache(S.me)) saveCache();
  status(""); renderAll(); takeJump(); offerSetup();
}

// ---------- tabs ----------
function showView(v){
  S.view = v;
  for (const x of $("tabs").children) x.setAttribute("aria-pressed", x.dataset.v === v);
  for (const k of ["board","inbox","kids","reno","house","gifts","contacts","health","travel"]) $("v-"+k).hidden = k !== v;
  $("app").classList.toggle("sub", v !== "board");
  renderTitle();
  $("copen").setAttribute("aria-pressed", v === "contacts");
  scrollTo(0,0);
}
$("tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (b) showView(b.dataset.v); });
// The header names the page you're on. Big dates and Sign out show on Today only.
function renderTitle(){ $("ttl").textContent = { board:"Home base", inbox:"Notes to sort", kids:"Kids", reno:$("renotab").textContent, house:"Household", gifts:"Holidays", contacts:"Contacts", health:"Health", travel:"Travel" }[S.view]; }

function renderAll(){
  if (editing()) { pending = true; return; }
  pending = false;
  setPeople(); renderDates(); renderBoard(); renderInbox(); renderLists(); renderReno(); renderPurchase(); renderBoxes(); renderHouseName(); renderGifts(); renderAddresses(); if (EVERYDAY) renderHealth(); else { renderKids(); renderCare(); renderPlan(); renderBags(); } renderContacts(); renderBuys(); renderTopics(); renderGroceries(); renderFile(); renderWants();
  if (!$("srch").hidden) renderSearch();
}

// ---------- big dates ----------
function renderDates(){
  const l = [...S.dates].sort((a,b) => a.date.localeCompare(b.date));
  $("dates").innerHTML = l.map(d => { const n = days(d.date);
    if (S.editDate === d.id) return `<form class="dt edit dt-edit" data-id="${esc(d.id)}"><span>${esc(d.label)}</span><input type="date" value="${esc(d.date)}" aria-label="New date for ${esc(d.label)}" required><div class="row"><button>Save</button><button type="button" class="sec dt-x">Cancel</button></div></form>`;
    return `<div class="dt"><button type="button" class="dt-go" data-id="${esc(d.id)}" aria-label="Change the date for ${esc(d.label)}"><b>${n < 0 ? "Past" : n === 0 ? "Today" : n}</b><span>${n > 0 ? (n === 1 ? "day to " : "days to ") : ""}${esc(d.label)}</span><small>${esc(fmt(d.date))}</small></button><button type="button" class="rm" data-id="${esc(d.id)}" aria-label="Remove ${esc(d.label)}">×</button></div>`;
  }).join("") + `<button type="button" class="addd" id="addd">+ Big date</button>`;
}
async function moveDate(d, date){
  const was = d.date; if (was === date) return;
  d.date = date; renderDates(); renderCal();
  await run(sb.from("dates").update({ date }).eq("id", d.id));
  toast(`${d.label} moved to ${fmt(date)}`, async () => { d.date = was; renderDates(); await run(sb.from("dates").update({ date: was }).eq("id", d.id)); });
}
$("dates").addEventListener("click", async e => {
  if (e.target.closest("#addd")) { $("df").hidden = !$("df").hidden; if (!$("df").hidden) $("dl").focus(); return; }
  const go = e.target.closest(".dt-go");
  if (go) { S.editDate = go.dataset.id; renderDates(); $("dates").querySelector(".dt-edit input")?.focus(); return; }
  if (e.target.closest(".dt-x")) { S.editDate = null; document.activeElement?.blur(); renderAll(); return; }
  const rm = e.target.closest(".rm"); if (!rm) return;
  const d = S.dates.find(x => x.id === rm.dataset.id);
  S.dates = S.dates.filter(x => x.id !== rm.dataset.id); renderDates();
  await run(sb.from("dates").delete().eq("id", rm.dataset.id));
  if (d) toast("Removed " + d.label, () => run(sb.from("dates").insert(d)).then(loadAll));
});
$("dates").addEventListener("submit", e => {
  const f = e.target.closest(".dt-edit"); if (!f) return;
  e.preventDefault();
  const d = S.dates.find(x => x.id === f.dataset.id), v = f.querySelector("input").value;
  S.editDate = null; document.activeElement?.blur();
  if (d && v) moveDate(d, v); else renderAll();
});
$("df").addEventListener("submit", async e => {
  e.preventDefault();
  await run(sb.from("dates").insert({ label: $("dl").value.trim(), date: $("dd").value }));
  $("dl").value = ""; $("dd").value = ""; $("df").hidden = true; loadAll();
});

// ---------- today ----------
$("a").innerHTML = opts(AREAS.map(x => x[0]), "Home & help");
$("o").innerHTML = opts(WHO, "Both");
$("r").innerHTML = ropts("");
function chips(){
  $("who").innerHTML = ["All",...WHO].map(v => `<button type="button" data-w="${esc(v)}" aria-pressed="${v===S.who}">${v==="All"?"Everyone":v==="Both"?"Shared":esc(v)}</button>`).join("");
}
// The filter stays as you left it on this phone.
function savedWho(){ try { const w = localStorage.getItem(WHO_KEY); S.who = ["All", ...WHO].includes(w) ? w : "All"; } catch {} }
savedWho(); chips();
// In the everyday layout, the people are whoever has a name in the members table.
function setPeople(){
  if (!EVERYDAY) return;
  const l = ["Both", ...new Set(S.members.map(m => String(m.name || "").trim()).filter(n => n && n !== "Both" && n !== "All"))];
  if (l.join("\n") === WHO.join("\n")) return;
  const v = $("o").value; WHO = l; $("o").innerHTML = opts(WHO, WHO.includes(v) ? v : "Both"); savedWho(); chips();
}
$("who").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.who = b.dataset.w; try { localStorage.setItem(WHO_KEY, S.who); } catch {} chips(); renderBoard(); } });

// plain leaves out the area and "both of you", for short lists where every line has the same ones.
function row(t, plain){
  const late = t.due && !t.done && days(t.due) < 0, open = S.open === t.id;
  return `<li class="task${t.done?" done":""}" data-id="${esc(t.id)}" style="--c:${col(t.area)}">
<input type="checkbox" class="ck" ${t.done?"checked":""} aria-label="Mark done: ${esc(t.title)}">
<div><button type="button" class="ttl" aria-expanded="${open}">${esc(t.title)}</button>
<div class="meta">${plain === true ? "" : `<span class="ar">${esc(t.area)}</span>`}${t.checklist && t.checklist !== t.area && S.view === "board" ? `<span>${esc(t.checklist)}</span>` : ""}${plain === true && t.owner === "Both" ? "" : `<span>${t.owner==="Both"?"Both of you":esc(t.owner)}</span>`}${t.due?`<span class="${late?"late":""}">${late?"Overdue, ":""}${esc(fmt(t.due))}</span>`:""}${t.recur?`<span>Repeats ${esc(RECUR[t.recur]||"").toLowerCase()}</span>`:""}</div>
${t.notes && !open ? `<p class="nt">${esc(t.notes)}</p>` : ""}
${!open ? attList(t, false) : ""}
${open ? `<div class="edit">
<label>To-do<input data-f="title" value="${esc(t.title)}"></label>
<div class="g"><label>Area<select data-f="area">${opts(AREAS.map(x=>x[0]),t.area)}</select></label>
<label>Who<select data-f="owner">${opts(WHO,t.owner)}</select></label>
<label>Due<input type="date" data-f="due" value="${esc(t.due||"")}"></label>
<label>Repeats<select data-f="recur">${ropts(t.recur)}</select></label></div>
<label>Notes<textarea data-f="notes" rows="3">${esc(t.notes||"")}</textarea></label>
<div class="attbox"><span class="lbl">Links and files</span>${attList(t, true)}
<div class="attadd"><input class="att-u" type="url" inputmode="url" placeholder="Paste a link" aria-label="Link"><input class="att-n" placeholder="Name (optional)" aria-label="Link name"><button type="button" class="sec att-add">Add link</button><label class="file">Attach file<input type="file" class="att-f" multiple></label></div></div>
<div class="acts"><button type="button" class="del">Delete</button><button type="button" class="cls">Close</button></div></div>` : ""}
</div></li>`;
}
function renderBoard(){
  // Checklist items join in once they have a due date, so a list can still remind you.
  const vis = S.tasks.filter(t => (!t.checklist || t.due) && (S.who==="All" || t.owner===S.who || (S.who!=="Both" && t.owner==="Both")));
  const by = (a,b) => (a.due||"9999").localeCompare(b.due||"9999") || a.title.localeCompare(b.title);
  const b = [[],[],[]];
  for (const t of vis.filter(t => !t.done).sort(by)) { const n = t.due ? days(t.due) : Infinity; b[n<=7?0:n<=30?1:2].push(t); }
  b.forEach((l,i) => { $("c"+i).innerHTML = l.length ? l.map(row).join("") : `<li class="empty">Nothing here.</li>`; $("n"+i).textContent = l.length; });
  const dn = vis.filter(t => t.done).sort((x,y) => String(y.done_at||"").localeCompare(String(x.done_at||""))).slice(0,50);
  $("c3").innerHTML = dn.map(row).join(""); $("dn").textContent = vis.filter(t => t.done).length;
  renderCal();
  fillFiles($("v-board"));
}

// ---------- calendar ----------
// Days school is closed are docs rows ("closed:<first day>"): the title is the reason, the body is the day or "first to last".
const closures = () => S.docs.filter(d => d.id.startsWith("closed:") && closedSpan(d.body)).sort((a, b) => a.body.localeCompare(b.body));
const closedText = d => { const [a, b] = closedSpan(d.body); return fmt(a) + (b === a ? "" : " to " + fmt(b)); };
// To-dos on their due dates, later turns of repeating ones, big dates, and holidays and birthdays.
const calMonthOf = s => s.slice(0, 7);
function occDates(o, from, to){
  const yearly = md => { const out = []; for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) out.push(`${y}-${md === "02-29" && new Date(y, 2, 0).getDate() === 28 ? "02-28" : md}`); return out; };
  const l = o.kind === "family" ? ocEntries(o).flatMap(e => yearly(e.md).map(d => [d, (e.kind === "anniversary" ? "💍 " : "🎂 ") + e.who]))
    : ocMoving(o) ? movingDates(o).map(d => [d, ocIcon(o) + " " + o.name])
    : o.date ? (o.yearly ? yearly(o.date.slice(5)) : [o.date]).map(d => [d, ocIcon(o) + " " + o.name]) : [];
  return l.filter(([d]) => d >= from && d <= to);
}
// Everything between two days, as { date: [{ c: color, h: html }] }.
function calItems(from, to){
  const out = {}, add = (d, c, h) => { if (d && d >= from && d <= to) (out[d] = out[d] || []).push({ c, h }); };
  for (const d of S.dates) add(d.date, "var(--ink)", `<li class="cali" style="--c:var(--ink)"><b>${esc(d.label)}</b><span>Big date</span></li>`);
  for (const o of S.occs) for (const [d, name] of occDates(o, from, to)) add(d, "var(--occ)", `<li class="cali" style="--c:var(--occ)"><button type="button" class="cal-oc" data-id="${esc(o.id)}">${esc(name)}</button><span>Holidays</span></li>`);
  for (const d of things()) { const w = thingParse(d.body).warranty; if (isDay(w)) add(w, "var(--ink)", `<li class="cali" style="--c:var(--ink)"><b>${esc(d.title)}: warranty ends</b><span>House file</span></li>`); }
  for (const d of closures()) for (const x of closedDays(d.body, from, to)) add(x, "var(--acc)", `<li class="cali" style="--c:var(--acc)"><b>No school: ${esc(d.title)}</b><span>${esc(closedText(d))}</span></li>`);
  const mine = S.tasks.filter(t => S.who === "All" || t.owner === S.who || (S.who !== "Both" && t.owner === "Both"));
  for (const t of mine.sort((a, b) => a.done - b.done || a.title.localeCompare(b.title))) {
    add(t.due, t.done ? "var(--line)" : col(t.area), row(t));
    if (!t.done && t.recur) for (const d of repeatsIn(t, from, to)) add(d, col(t.area), `<li class="cali" style="--c:${col(t.area)}"><b>${esc(t.title)}</b><span>Comes round again (${esc(RECUR[t.recur] || "").toLowerCase()})</span></li>`);
  }
  return out;
}
function showCal(on){
  S.cal = on; S.open = null;
  for (const b of $("calseg").children) b.setAttribute("aria-pressed", String((b.dataset.c === "cal") === on));
  $("cal").hidden = !on; $("bcols").hidden = $("bdone").hidden = on;
  renderBoard();
}
function goDay(d){ S.calDay = d; S.calMonth = calMonthOf(d); }
function renderCal(){
  if (!S.cal) { $("call").innerHTML = ""; return; }
  if (!S.calDay) goDay(today());
  const [y, m] = S.calMonth.split("-").map(Number), l = monthDays(y, m - 1), now = today();
  const from = S.calDay < l[0] ? S.calDay : l[0], to = S.calDay > l[l.length - 1] ? S.calDay : l[l.length - 1], items = calItems(from, to);
  $("calm").textContent = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month:"long", year:"numeric" });
  $("calg").innerHTML = l.map(d => {
    const it = items[d] || [], long = parse(d).toLocaleDateString(undefined, { weekday:"long", month:"long", day:"numeric" });
    return `<button type="button" data-d="${d}" class="${calMonthOf(d) === S.calMonth ? "" : "off"}${d === now ? " now" : ""}" aria-pressed="${d === S.calDay}"${d === now ? ' aria-current="date"' : ""} aria-label="${esc(long)}, ${it.length ? it.length + (it.length === 1 ? " thing" : " things") : "nothing"}"><b>${Number(d.slice(8))}</b><span>${it.slice(0, 3).map(x => `<i style="background:${x.c}"></i>`).join("")}${it.length > 3 ? "<em>+</em>" : ""}</span></button>`;
  }).join("");
  const day = items[S.calDay] || [];
  $("cald").textContent = parse(S.calDay).toLocaleDateString(undefined, { weekday:"long", month:"long", day:"numeric" });
  $("call").innerHTML = day.map(x => x.h).join("") || `<li class="empty">Nothing on this day.</li>`;
  fillFiles($("call"));
}
$("calseg").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const on = b.dataset.c === "cal"; try { localStorage.setItem(CAL_KEY, on ? "1" : ""); } catch {} showCal(on); });
const moveMonth = n => { const [y, m] = S.calMonth.split("-").map(Number); S.calMonth = calMonthOf(iso(new Date(y, m - 1 + n, 1))); renderCal(); };
$("calp").addEventListener("click", () => moveMonth(-1));
$("caln").addEventListener("click", () => moveMonth(1));
$("calt").addEventListener("click", () => { goDay(today()); renderCal(); });
$("calg").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; S.open = null; goDay(b.dataset.d); renderCal(); $("calg").querySelector(`[data-d="${S.calDay}"]`)?.focus(); });
$("call").addEventListener("click", e => { const b = e.target.closest(".cal-oc"); if (b) { showView("gifts"); openOc(b.dataset.id); } });
$("cala").addEventListener("submit", async e => {
  e.preventDefault(); const typed = $("calx").value.trim(); if (!typed) return;
  const q = quick(typed), due = !q.big && q.due || S.calDay; $("calx").value = "";
  if (await run(sb.from("tasks").insert({ title: q.big ? typed : q.title || typed, area: q.area || "Home & help", owner: q.owner || "Both", due, recur:"" }))) goDay(due);
  loadAll();
});

async function update(id, patch){
  const t = S.tasks.find(x => x.id === id); if (!t) return;
  Object.assign(t, patch); if (S.cal && patch.due) goDay(patch.due); renderAll();
  await run(sb.from("tasks").update(patch).eq("id", id));
}
async function toggleDone(id, done){
  const t = S.tasks.find(x => x.id === id); if (!t) return;
  await update(id, { done, done_at: done ? new Date().toISOString() : null });
  if (!done) return;
  const attach = () => openAttach(id), label = "Add link or file";
  // Unticking and ticking again must not add a second copy of the next one.
  const same = x => x.id !== t.id && !x.done && x.recur === t.recur && x.title === t.title && x.area === t.area && (x.checklist || null) === (t.checklist || null);
  if (t.recur && !S.tasks.some(same)) {
    const { id:_i, created_at:_c, done:_d, done_at:_da, ...rest } = t;
    const keep = "attachments" in t ? { attachments: atts(t).filter(a => a.when !== "done") } : {};
    await run(sb.from("tasks").insert({ ...rest, ...keep, due: nextDue(t), done:false }));
    toast("Done. Next one added for " + fmt(nextDue(t)), attach, label);
    loadAll();
  } else if (!isBag(t.checklist)) toast("Done", attach, label);
}
async function removeTask(id){
  const t = S.tasks.find(x => x.id === id); if (!t) return;
  S.open = null; if (document.activeElement) document.activeElement.blur();
  S.tasks = S.tasks.filter(x => x.id !== id); renderAll();
  await run(sb.from("tasks").delete().eq("id", id));
  toast("Deleted " + t.title, () => run(sb.from("tasks").insert(t)).then(loadAll));
}

// A to-do is drawn on Today and in its own section, so find the copy in the view that's showing.
const taskEl = (id, inner = "") => $("v-" + S.view).querySelector(`.task[data-id="${CSS.escape(id)}"] ${inner}`);
const unfold = el => { for (let d = el?.closest("details"); d; d = d.parentElement.closest("details")) d.open = true; };
document.addEventListener("click", e => {
  const li = e.target.closest(".task"); if (!li) return; const id = li.dataset.id;
  if (e.target.closest(".ttl")) {
    S.open = S.open === id ? null : id; if (document.activeElement) document.activeElement.blur(); renderAll();
    if (S.open) taskEl(id, "[data-f=title]")?.focus();
  } else if (e.target.closest(".cls")) { S.open = null; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".del")) removeTask(id);
  else if (e.target.closest(".att-add")) addLink(id, li);
  else if (e.target.closest(".att-x")) removeAtt(id, Number(e.target.closest(".att-x").dataset.i));
});
document.addEventListener("keydown", e => {
  if (e.key !== "Enter" || !e.target.closest(".task .att-u, .task .att-n")) return;
  e.preventDefault(); const li = e.target.closest(".task"); addLink(li.dataset.id, li);
});
document.addEventListener("change", e => {
  const li = e.target.closest(".task"); if (!li) return; const id = li.dataset.id;
  if (e.target.classList.contains("ck")) toggleDone(id, e.target.checked);
  else if (e.target.classList.contains("att-f")) addFiles(id, e.target);
  else if (e.target.dataset.f) {
    const f = e.target.dataset.f; let v = e.target.value;
    if (f === "title" && !v.trim()) return;
    if (f === "due" && !v) v = null;
    update(id, { [f]: v });
  }
});

// ---------- quick add: the reading of dates, people and areas from plain words is in quick.js ----------
const quick = text => window.HBQ.quick(text, S.dates, WHO.slice(1), EVERYDAY ? window.HBQ.EVERYDAY_WORDS : undefined);
const touched = new Set();
for (const id of ["a","o","d"]) $(id).addEventListener("change", () => touched.add(id));
function quickHint(){
  const v = $("t").value.trim(), q = v ? quick(v) : null, h = $("qh");
  if (!q) { h.textContent = ""; return; }
  if (q.big) { h.textContent = `Press Add to move ${q.big.label} to ${fmt(q.date)}.`; return; }
  const bits = [];
  if (q.due && !touched.has("d")) bits.push("due " + fmt(q.due));
  if (q.owner && !touched.has("o")) bits.push(q.owner);
  if (q.area && !touched.has("a")) bits.push(q.area);
  h.textContent = bits.length ? `Will add “${q.title}”: ${bits.join(" · ")}` : "";
}
// On a phone the area, who, date and repeat boxes appear once you start typing, so Today opens on your to-dos.
function addOpen(){ $("add").classList.toggle("on", !!$("t").value.trim() || S.stage.length > 0); }
$("t").addEventListener("input", () => { quickHint(); addOpen(); });
$("add").addEventListener("submit", async e => {
  e.preventDefault(); const typed = $("t").value.trim(); if (!typed) return;
  const q = quick(typed);
  if (q.big && !S.stage.length) { $("t").value = ""; quickHint(); addOpen(); await moveDate(q.big, q.date); return; }
  const row = { title: q.title || typed, area: touched.has("a") ? $("a").value : (q.area || $("a").value), owner: touched.has("o") ? $("o").value : (q.owner || $("o").value), due: $("d").value || (touched.has("d") ? null : q.due) || null, recur:$("r").value };
  if (q.big) row.title = typed;
  touched.clear(); $("a").value = "Home & help"; $("o").value = "Both"; $("qh").textContent = "";
  const staged = S.stage; S.stage = []; renderStage(); $("aap").hidden = true; $("aa").setAttribute("aria-expanded", "false");
  $("t").value = ""; $("d").value = ""; $("r").value = ""; addOpen(); $("t").focus();
  if (staged.length) {
    status("Uploading…"); const list = [];
    for (const x of staged) { const a = x.kind === "file" ? await uploadFile(x.file) : x; if (a) list.push(a); }
    row.attachments = list; status("");
  }
  const made = await run(sb.from("tasks").insert(row).select().single()); await loadAll();
  if (!made || !made.id) return;
  if (S.cal) { if (made.due) { goDay(made.due); renderCal(); } else toast("Added with no date. It's in the List view."); return; }
  // On a phone the later lists are folded shut, so say where the new to-do went.
  const n = made.due ? days(made.due) : Infinity, fold = n <= 7 ? null : $(n <= 30 ? "f1" : "f2");
  if (fold && !fold.open) toast(`Added under ${n <= 30 ? "Next 30 days" : "Later or no date"}`, () => { fold.open = true; flash(taskEl(made.id)); }, "Show");
});

// ---------- notes to sort (the inbox) ----------
// Saves a note or screenshot to sort later. Returns true once it's saved.
async function saveNote(body, file){
  let image_path = null;
  if (file) {
    status("Saving…");
    image_path = crypto.randomUUID() + "." + ((file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g,"") || "png");
    const { error } = await sb.storage.from("inbox").upload(image_path, file, { contentType: file.type || "image/png" });
    if (error) { fail(error); return false; }
    status("");
  }
  return !!await run(sb.from("inbox").insert({ body, image_path }));
}
async function noteFromToday(file){
  const body = $("t").value.trim();
  if (!await saveNote(body, file)) return;
  $("t").value = ""; quickHint(); addOpen();
  toast("Saved to sort later"); loadAll();
}
// With words typed, Note saves them. With nothing typed, it opens the page for a longer note.
$("tnote").addEventListener("click", () => { if ($("t").value.trim()) noteFromToday(null); else { showView("inbox"); $("inb").focus(); } });
$("tshot").addEventListener("change", () => { const f = $("tshot").files[0]; $("tshot").value = ""; if (f) noteFromToday(f); });
$("tosort").addEventListener("click", () => showView("inbox"));
$("inback").addEventListener("click", () => showView("board"));
$("inf-file").addEventListener("change", () => { $("fname").textContent = $("inf-file").files[0]?.name || ""; });
$("inf").addEventListener("submit", async e => {
  e.preventDefault();
  const body = $("inb").value.trim(), file = $("inf-file").files[0];
  if (!body && !file) return;
  if (!await saveNote(body, file)) return;
  $("inb").value = ""; $("inf-file").value = ""; $("fname").textContent = "";
  loadAll();
});
const urlCache = {};
async function signed(path){
  const c = urlCache[path]; if (c && c.exp > Date.now()) return c.u;
  const { data } = await sb.storage.from("inbox").createSignedUrl(path, 3600);
  const u = data?.signedUrl || ""; if (u) urlCache[path] = { u, exp: Date.now() + 50 * 60e3 };
  return u;
}
function renderInbox(){
  const n = S.inbox.length;
  $("tosort").hidden = !n; $("inn").textContent = `${n} note${n === 1 ? "" : "s"} to sort`;
  $("inlist").innerHTML = n ? S.inbox.map(i => {
    const conv = S.converting === i.id;
    const first = (i.body || "").split("\n")[0].slice(0,120);
    return `<li class="inb" data-id="${esc(i.id)}">
${i.image_path ? `<img alt="Screenshot" data-path="${esc(i.image_path)}">` : ""}
${i.body ? `<p>${esc(i.body)}</p>` : ""}
<span class="hint">Added ${esc(fmt(i.created_at.slice(0,10)))}</span>
${conv ? `<div class="conv edit">
<label>To-do<input class="cv-t" value="${esc(first)}" placeholder="What needs doing?"></label>
<div class="g"><label>Area<select class="cv-a">${opts(AREAS.map(x=>x[0]),"Home & help")}</select></label>
<label>Who<select class="cv-o">${opts(WHO,"Both")}</select></label>
<label>Due<input type="date" class="cv-d"></label>
<label>Repeats<select class="cv-r">${ropts("")}</select></label></div>
<div class="acts"><button type="button" class="cv-cancel">Cancel</button><button type="button" class="cv-save" style="background:var(--ink);color:var(--bg)">Add to-do</button></div></div>`
: `<div class="row"><button type="button" class="cv-go">Make it a to-do</button><button type="button" class="sec cv-clear">Clear</button></div>`}
</li>`;
  }).join("") : `<li class="empty">Nothing to sort.</li>`;
  for (const img of $("inlist").querySelectorAll("img[data-path]")) signed(img.dataset.path).then(u => { if (u.startsWith("https://")) img.src = u; });
}
async function clearInbox(i, keepImage){
  S.inbox = S.inbox.filter(x => x.id !== i.id); renderAll();
  await run(sb.from("inbox").delete().eq("id", i.id));
  if (i.image_path && !keepImage) await sb.storage.from("inbox").remove([i.image_path]);
}
$("inlist").addEventListener("click", async e => {
  const li = e.target.closest(".inb"); if (!li) return;
  const i = S.inbox.find(x => x.id === li.dataset.id); if (!i) return;
  if (e.target.closest(".cv-go")) { S.converting = i.id; renderAll(); $("inlist").querySelector(`[data-id="${CSS.escape(i.id)}"] .cv-t`)?.focus(); }
  else if (e.target.closest(".cv-cancel")) { S.converting = null; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".cv-clear")) clearInbox(i);
  else if (e.target.closest(".cv-save")) {
    const title = li.querySelector(".cv-t").value.trim(); if (!title) return;
    const row = { title, area: li.querySelector(".cv-a").value, owner: li.querySelector(".cv-o").value, due: li.querySelector(".cv-d").value || null, recur: li.querySelector(".cv-r").value, notes: i.body || "",
      attachments: i.image_path ? [{ kind:"file", name:"Screenshot", path:i.image_path, at:new Date().toISOString() }] : [] };
    S.converting = null; document.activeElement?.blur();
    if (!await run(sb.from("tasks").insert(row))) return;
    await clearInbox(i, true);
    toast("Added to " + row.area); loadAll();
  }
});

// ---------- links and files on to-dos ----------
// Files go in the private inbox bucket under tasks/, so the same members-only rules apply.
const atts = t => Array.isArray(t.attachments) ? t.attachments : [];
function fixUrl(v){
  v = String(v || "").trim(); if (!v) return "";
  if (!/^https?:\/\//i.test(v)) v = "https://" + v;
  try { const u = new URL(v); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : ""; } catch { return ""; }
}
function linkName(u){
  try { const x = new URL(u); const h = x.hostname.replace(/^www\./, "");
    if (/docs\.google\.com/.test(h)) return /spreadsheets/.test(x.pathname) ? "Google Sheet" : /presentation/.test(x.pathname) ? "Google Slides" : /forms/.test(x.pathname) ? "Google Form" : "Google Doc";
    if (/drive\.google\.com/.test(h)) return /folders/.test(x.pathname) ? "Drive folder" : "Drive file";
    return h; } catch { return u; }
}
function attList(t, editable){
  const a = atts(t); if (!a.length) return "";
  return `<ul class="atts">${a.map((x, i) => {
    const href = x.kind === "link" && /^https?:\/\//i.test(x.url || "") ? ` href="${esc(x.url)}"` : "";
    const path = x.kind === "file" && x.path ? ` data-path="${esc(x.path)}"` : "";
    return `<li><a${href}${path} target="_blank" rel="noopener">${x.kind === "file" ? "📎" : "🔗"} ${esc(x.name || "Link")}${x.when === "done" ? " <small>· when finished</small>" : ""}</a>${editable ? `<button type="button" class="att-x" data-i="${i}" aria-label="Remove ${esc(x.name || "link")}">×</button>` : ""}</li>`;
  }).join("")}</ul>`;
}
function fillFiles(root){
  for (const a of root.querySelectorAll("a[data-path]")) signed(a.dataset.path).then(u => { if (u.startsWith("https://")) a.href = u; });
}
async function uploadFile(file){
  const ext = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  const path = "tasks/" + crypto.randomUUID() + "." + ext;
  const { error } = await sb.storage.from("inbox").upload(path, file, { contentType: file.type || "application/octet-stream" });
  if (error) { fail(error); return null; }
  return { kind:"file", name: file.name || "File", path, at: new Date().toISOString() };
}
async function addAtts(id, items){
  const t = S.tasks.find(x => x.id === id); if (!t || !items.length) return;
  const when = t.done ? "done" : "";
  document.activeElement?.blur();
  await update(id, { attachments: [...atts(t), ...items.map(x => when ? { ...x, when } : x)] });
}
function addLink(id, li){
  const url = fixUrl(li.querySelector(".att-u").value);
  if (!url) { status("That link didn't look right. Paste the whole address."); return; }
  status("");
  addAtts(id, [{ kind:"link", url, name: li.querySelector(".att-n").value.trim() || linkName(url), at: new Date().toISOString() }]);
}
async function addFiles(id, input){
  const files = [...input.files]; if (!files.length) return;
  status("Uploading…"); const list = [];
  for (const f of files) { const a = await uploadFile(f); if (a) list.push(a); }
  status(""); await addAtts(id, list);
}
async function removeAtt(id, i){
  const t = S.tasks.find(x => x.id === id); const a = t && atts(t)[i]; if (!a) return;
  if (!confirm(`Remove ${a.name || "this"} from the to-do?`)) return;
  const rest = atts(t).filter((_, k) => k !== i);
  document.activeElement?.blur();
  await update(id, { attachments: rest });
  // Delete the file itself only if no other to-do (like a repeat) still uses it.
  if (a.kind === "file" && !S.tasks.some(x => atts(x).some(y => y.path === a.path))) await sb.storage.from("inbox").remove([a.path]);
}
function openAttach(id){
  const t = S.tasks.find(x => x.id === id); if (!t) return;
  S.open = id; document.activeElement?.blur(); renderAll(); unfold(taskEl(id));
  taskEl(id, ".attbox")?.scrollIntoView({ block:"center", behavior:"smooth" });
}
// Links and files picked while adding a new to-do.
function renderStage(){
  $("aas").innerHTML = S.stage.map((x, i) => `<li><a>${x.kind === "file" ? "📎" : "🔗"} ${esc(x.name)}</a><button type="button" class="att-x" data-i="${i}" aria-label="Remove ${esc(x.name)}">×</button></li>`).join("");
  $("aa").textContent = S.stage.length ? `📎 ${S.stage.length}` : "📎 Attach";
}
$("aa").addEventListener("click", () => { const h = !$("aap").hidden; $("aap").hidden = h; $("aa").setAttribute("aria-expanded", String(!h)); });
function stageLink(){
  const url = fixUrl($("aau").value); if (!url) { status("That link didn't look right. Paste the whole address."); return; }
  status(""); S.stage.push({ kind:"link", url, name: $("aan").value.trim() || linkName(url), at: new Date().toISOString() });
  $("aau").value = ""; $("aan").value = ""; renderStage();
}
$("aal").addEventListener("click", stageLink);
for (const el of [$("aau"), $("aan")]) el.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); stageLink(); } });
$("aaf").addEventListener("change", () => { for (const f of $("aaf").files) S.stage.push({ kind:"file", file:f, name:f.name || "File" }); $("aaf").value = ""; renderStage(); });
$("aas").addEventListener("click", e => { const x = e.target.closest(".att-x"); if (x) { S.stage.splice(Number(x.dataset.i), 1); renderStage(); } });

// ---------- checklists ----------
// Any checklist with "address" in its name shows under New house > Moving > Address updates.
const isAddr = name => !EVERYDAY && /\baddress/i.test(name || "");
const KIDS = ["Eshaan","Baby"];
const newArea = {};   // checklists just started that have no items yet
// A checklist belongs to the area most of its items have.
function listArea(name){
  const n = {}; for (const t of S.tasks) if (t.checklist === name) n[t.area] = (n[t.area] || 0) + 1;
  const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  return top ? (AREAS.some(x => x[0] === top) ? top : "Home & help") : newArea[name] || (isAddr(name) ? "Moving" : "Home & help");
}
const listNames = () => [...new Set([...S.tasks.filter(t => t.checklist).map(t => t.checklist), ...S.newLists])].sort((a, b) => a.localeCompare(b));
function listHtml(name){
  const items = S.tasks.filter(t => t.checklist === name).sort((a,b) => (a.done - b.done) || (a.due||"9999").localeCompare(b.due||"9999") || a.title.localeCompare(b.title));
  const done = items.filter(t => t.done).length, pct = items.length ? Math.round(done / items.length * 100) : 0;
  return `<section class="list lf" data-list="${esc(name)}"><details${isAddr(name) || S.openLists.has(name) ? " open" : ""}>
<summary><b>${esc(name)}</b><small>${done} of ${items.length}</small><span class="bar"><i style="width:${pct}%"></i></span></summary>
${isBag(name) && done ? `<div class="bagtop"><span>${done === items.length ? "All packed." : `${items.length - done} still to pack.`}</span><button type="button" class="sec bagre">Start again</button></div>` : ""}
<ul>${items.map(t => row(t, isBag(name))).join("")}</ul>
<form class="row additem"><input placeholder="Add to ${esc(name)}" aria-label="Add to ${esc(name)}"><button>Add</button></form>
</details></section>`;
}
document.addEventListener("toggle", e => {
  const l = e.target.closest?.(".lf"); if (!l) return;
  if (e.target.open) S.openLists.add(l.dataset.list); else S.openLists.delete(l.dataset.list);
}, true);
function renderLists(){
  const names = listNames(), addr = names.filter(isAddr);
  $("klists").innerHTML = names.filter(n => !isAddr(n) && !isBag(n) && listArea(n) === S.kid).map(listHtml).join("");
  $("addrlists").innerHTML = (addr.length ? addr : ["Address updates"]).map(listHtml).join("");
  fillFiles($("addrlists")); fillFiles($("klists"));
}
document.addEventListener("submit", async e => {
  if (!e.target.matches(".additem")) return;
  e.preventDefault();
  const sec = e.target.closest(".list"), inp = e.target.querySelector("input"), title = inp.value.trim(); if (!title) return;
  const name = sec.dataset.list, sample = S.tasks.find(t => t.checklist === name), area = listArea(name);
  inp.value = "";
  await run(sb.from("tasks").insert({ title, checklist: name, area, owner: sample?.owner || "Both" }));
  S.newLists = S.newLists.filter(n => n !== name); loadAll();
});
// Starts an empty checklist in a section. Names are shared across the app, so each one can be used once.
function startList(n, area, root){
  if (ownPage(n)) { if (n === GROC) { showView("house"); showHousehold(GROC); } else { showView("reno"); showR("upkeep"); } return; }
  if (S.tasks.some(t => t.checklist === n)) { status(`There's already a checklist called ${n}.`); return; }
  status(""); newArea[n] = area; if (!S.newLists.includes(n)) S.newLists.push(n);
  S.openLists.add(n); renderLists(); renderTopics();
  if (isAddr(n)) { showView("reno"); showR("address"); root = $("addrlists"); }
  root.querySelector(`[data-list="${CSS.escape(n)}"] .additem input`)?.focus();
}

// ---------- sections: one block of to-dos, checklists and people per area ----------
// Kids has its own page (it also holds the delivery plan). People come from Contacts by group.
const PEOPLE = EVERYDAY ? { "Home & help":["Home help and repairs"], "Money & admin":["Money and insurance"], "Health":["Doctors and health"], "Travel":["Travel"] }
  : { "Purchase":["House purchase","Lenders","Inspectors"], "Moving":["Movers and home help"], "Renovation":["Contractors"], "Eshaan":["Preschools and care"], "Baby":["Doctors and hospital"], "Home & help":["Movers and home help"] };
const TOPICS = EVERYDAY ? { "todo-home":"Home & help", "todo-money":"Money & admin", "todo-health":"Health", "todo-travel":"Travel" }
  : { "todo-purchase":"Purchase", "todo-moving":"Moving", "todo-renovation":"Renovation", "todo-home":"Home & help", "todo-money":"Money & admin", "todo-work":"Work handoff" };
const topicEl = (id, part) => $("r-" + id).querySelector("." + part);
for (const [id, area] of Object.entries(TOPICS)) {
  const root = $("r-" + id);
  root.innerHTML = `<section class="list"><h2>To-dos <small class="tp-n"></small></h2>
<form class="row kadd tp-add"><input autocomplete="off" placeholder="Add a to-do, e.g. Call Friday" aria-label="New to-do for ${esc(area)}"><button>Add</button></form>
<ul class="tp-open"></ul>
<details class="tp-done"><summary>Done (<span class="tp-dn">0</span>)</summary><ul class="tp-donel"></ul></details></section>
<h2>Lists</h2><div class="tp-lists"></div>
<form class="row card tp-newlist"><input placeholder="New checklist name" aria-label="New checklist name for ${esc(area)}"><button>Start a checklist</button></form>
${PEOPLE[area] ? `<section class="list"><h2>People</h2><div class="tp-people"></div><div class="row"><button type="button" class="sec tp-person">+ Add a contact</button></div></section>` : ""}`;
  root.querySelector(".tp-add").addEventListener("submit", e => { e.preventDefault(); const i = e.target.querySelector("input"), v = i.value.trim(); i.value = ""; if (v) addTo(area, v); });
  root.querySelector(".tp-newlist").addEventListener("submit", e => { e.preventDefault(); const i = e.target.querySelector("input"), n = i.value.trim(); i.value = ""; if (n) startList(n, area, root); });
  root.querySelector(".tp-person")?.addEventListener("click", () => { showView("contacts"); newContact(PEOPLE[area][0]); });
  root.querySelector(".tp-people")?.addEventListener("click", openPerson);
}
async function addTo(area, typed){
  const q = quick(typed);
  await run(sb.from("tasks").insert({ title: q.big ? typed : q.title || typed, area, owner: q.owner || "Both", due: q.due || null, recur:"" })); loadAll();
}
function openPerson(e){ const card = e.target.closest(".ctn") && e.target.closest(".ct"); if (card) card.dataset.id.startsWith("bid:") ? goTo("bid", card.dataset.id.slice(4)) : goTo("contact", card.dataset.id); }
function peopleHtml(area){
  const l = [...S.contacts, ...bidContacts()].filter(c => PEOPLE[area].includes(c.grp)).sort((a, b) => a.name.localeCompare(b.name));
  return l.length ? l.map(c => contactCard(c, [], false)).join("") : S.contactsMissing ? CTSETUP : `<p class="empty">People you add to Contacts under ${PEOPLE[area].join(", ")} show here.</p>`;
}
function areaTasks(area){
  const mine = S.tasks.filter(t => !t.checklist && t.area === area);
  return [mine.filter(t => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || a.title.localeCompare(b.title)),
    mine.filter(t => t.done).sort((a, b) => String(b.done_at || "").localeCompare(String(a.done_at || "")))];
}
function renderTopics(){
  const names = listNames().filter(n => !isAddr(n) && !ownPage(n));
  for (const [id, area] of Object.entries(TOPICS)) {
    const [open, done] = areaTasks(area), lists = names.filter(n => listArea(n) === area);
    topicEl(id, "tp-n").textContent = open.length;
    topicEl(id, "tp-open").innerHTML = open.map(row).join("") || `<li class="empty">Nothing here.</li>`;
    topicEl(id, "tp-donel").innerHTML = done.slice(0, 50).map(row).join("");
    topicEl(id, "tp-dn").textContent = done.length; topicEl(id, "tp-done").hidden = !done.length;
    topicEl(id, "tp-lists").innerHTML = lists.map(listHtml).join("") || `<p class="empty">No checklists here yet.</p>`;
    if (PEOPLE[area]) { topicEl(id, "tp-people").innerHTML = peopleHtml(area); $("r-" + id).querySelector(".tp-person").hidden = S.contactsMissing; }
    fillFiles($("r-" + id));
  }
}
// Household holds everyday home, money and work.
function showHousehold(area){
  S.hh = area;
  for (const x of $("hseg").children) x.setAttribute("aria-pressed", x.dataset.h === area);
  for (const [id, a] of Object.entries(TOPICS)) if (["Home & help","Money & admin","Work handoff"].includes(a)) $("r-" + id).hidden = a !== area;
  $("r-groceries").hidden = area !== GROC;
}
$("hseg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) showHousehold(b.dataset.h); });
// Opens the page an area lives on.
function showArea(area){
  if (EVERYDAY && (area === "Health" || area === "Travel")) { showView(area.toLowerCase()); return; }
  if (KIDS.includes(area)) { showKid(area); showView("kids"); return; }
  const id = Object.keys(TOPICS).find(k => TOPICS[k] === area) || "todo-home";
  if (RVIEWS.includes(id)) { showView("reno"); showR(id); } else { showView("house"); showHousehold(TOPICS[id]); }
}

// ---------- renovation ----------
const ITEMS = [
 ["Drawings, engineering, Title 24, design review",1],["Soils report",1],["Permits and city fees",1],["Lifting and shoring",1],
 ["Utility disconnect and reconnect",1],["Foundation and slab",1],["Perimeter drain, sump, waterproofing",1],
 ["Seismic: anchor bolts, shear walls, connections",1],["Chimney removal, full height, with roof patch",1],["Framing and beams",1],
 ["Siding and shear wall",1],["Windows and exterior doors",1],["200A service upgrade",1],["Whole-house rewire",1],
 ["Plumbing: basement and new baths",1],["Upstairs in-wall repipe and meter line",1],["HVAC and water heater (all-electric)",1],
 ["Insulation and sound insulation",1],["Drywall and upstairs plaster patching",1],["Front stairs and handrail",1],
 ["Rear courtyard steps and area drain",1],["Lead and asbestos",1],
 ["Interior stair",2],["Bathroom finishes (labor)",2],["Flooring, doors, trim, paint (labor)",2],["Closets and laundry cabinets",2],
 ["Installing owner-supplied items",2],["Debris removal and site protection",0]];
const BSTAT = ["Invited","Walkthrough","Bid received","Declined","Selected"];
const num = v => (v === null || v === undefined || v === "") ? null : Number(v);
const line = (bid, item) => S.lines.find(l => l.bid_id === bid && l.item === item) || {};

// The house tab has three sections, each with its to-dos first and then its own views. showR takes a view name.
const RGROUPS = {
  purchase: [["todo-purchase","To-dos"],["purchase","Notes and documents"]],
  moving: [["todo-moving","To-dos"],["boxes","Boxes"],["address","Address updates"]],
  renovation: [["todo-renovation","To-dos"],["bids","Bids"],["compare","Compare"],["package","Package"],["buys","Purchases"]],
  want: [["want","Items to buy"]],
  file: [["facts","Key facts"],["things","Appliances"],["upkeep","Upkeep"]]
};
const RVIEWS = Object.values(RGROUPS).flat().map(([v]) => v);
const rlast = {};
function showR(r){
  S.rview = r;
  const g = Object.keys(RGROUPS).find(k => RGROUPS[k].some(([v]) => v === r)), views = RGROUPS[g];
  rlast[g] = r;
  for (const x of $("rseg").children) x.setAttribute("aria-pressed", x.dataset.g === g);
  $("rsub").hidden = views.length < 2;
  $("rsub").innerHTML = views.map(([v, label]) => `<button type="button" data-r="${v}" aria-pressed="${v === r}">${label}</button>`).join("");
  for (const v of RVIEWS) $("r-"+v).hidden = v !== r;
}
$("rseg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) showR(rlast[b.dataset.g] || RGROUPS[b.dataset.g][0][0]); });
$("rsub").addEventListener("click", e => { const b = e.target.closest("button"); if (b) showR(b.dataset.r); });

// The house tab's name lives in the private database (docs row "house-name"), so the address never lands on GitHub.
function renderHouseName(){ $("renotab").textContent = S.docs.find(d => d.id === "house-name")?.title || "New house"; renderTitle(); }
$("rname").addEventListener("click", async () => {
  const cur = $("renotab").textContent, v = prompt("Name for this tab", cur);
  if (v === null || !v.trim() || v.trim() === cur) return;
  const row = { id:"house-name", title: v.trim().slice(0, 24), body:"" };
  const i = S.docs.findIndex(d => d.id === row.id); if (i >= 0) S.docs[i] = row; else S.docs.push(row);
  renderHouseName();
  await run(sb.from("docs").upsert(row));
});

function bidCard(b){
  const open = S.openBid === b.id;
  const filled = ITEMS.filter(([it]) => line(b.id, it).status).length;
  const lineTotal = ITEMS.reduce((s,[it]) => s + (num(line(b.id, it).price) || 0), 0);
  const inp = (f, label, type="text") => `<label>${label}<input data-bf="${f}" type="${type}"${type==="number"?' inputmode="decimal" step="1000"':""} value="${esc(b[f] ?? "")}"></label>`;
  const lineRow = ([it]) => { const l = line(b.id, it);
    return `<div class="line"><span>${esc(it)}</span><select data-li="${esc(it)}" data-lf="status" aria-label="${esc(it)}: included?"><option value=""></option>${["Included","Excluded","Allowance"].map(s => `<option${l.status===s?" selected":""}>${s}</option>`).join("")}</select><input data-li="${esc(it)}" data-lf="price" type="number" inputmode="decimal" placeholder="$" aria-label="${esc(it)}: price" value="${esc(l.price ?? "")}"></div>`; };
  return `<section class="bid${b.status==="Selected"?" sel":b.status==="Declined"?" dec":""}" data-bid="${esc(b.id)}">
<div class="hd"><b>${esc(b.contractor)}</b><select data-bf="status" aria-label="Status" style="width:auto">${BSTAT.map(s => `<option${b.status===s?" selected":""}>${s}</option>`).join("")}</select></div>
${b.contact ? `<span class="hint">${esc(b.contact)}</span>` : ""}
<div class="g3">${inp("phase1","Phase 1 $","number")}${inp("phase2","Phase 2 $","number")}${inp("together","Both together $","number")}</div>
<div class="g3">${inp("start_date","Could start")}${inp("duration","Duration")}${inp("move_out","Move-out time")}</div>
<div class="g3">${inp("folder","Drive folder link","url")}<div style="align-self:end">${String(b.folder||"").startsWith("https://") ? `<a class="folderlink" href="${esc(b.folder)}" target="_blank" rel="noopener">Open their folder</a>` : ""}</div></div>
<label>Answers and notes (lift height, references, design review, warranty, layout ideas)<textarea data-bf="notes" rows="4">${esc(b.notes||"")}</textarea></label>
${"in_contacts" in b ? `<label class="chk"><input type="checkbox" class="b-ct"${b.in_contacts ? " checked" : ""}> Show in Contacts</label>` : ""}
<div class="row"><button type="button" class="sec b-lines" aria-expanded="${open}">${open?"Hide":"Line items"} (${filled} of ${ITEMS.length} filled${lineTotal?`, ${esc(usd0(lineTotal))}`:""})</button><button type="button" class="sec b-del" style="color:var(--acc)">Remove</button></div>
${open ? `<div class="lines"><div class="ph">Phase 1: shell</div>${ITEMS.filter(x=>x[1]===1).map(lineRow).join("")}<div class="ph">Phase 2: finish</div>${ITEMS.filter(x=>x[1]===2).map(lineRow).join("")}<div class="ph">Both phases</div>${ITEMS.filter(x=>x[1]===0).map(lineRow).join("")}</div>` : ""}
</section>`;
}

const usd0 = n => Number(n).toLocaleString(undefined,{style:"currency",currency:"USD",maximumFractionDigits:0});
function cmpCell(v, low){ return v === null ? "—" : `<span class="${v===low?"low":""}">${esc(usd0(v))}</span>`; }
function renderReno(){
  $("bids").innerHTML = S.bids.length ? S.bids.map(bidCard).join("") : `<p class="empty">No contractors yet. Add the firms you're sending the package to.</p>`;
  const live = S.bids.filter(b => b.status !== "Declined");
  if (!live.length) { $("cmp").innerHTML = `<tr><td class="empty">Add contractors on the Bids screen to compare them here.</td></tr>`; }
  else {
    const lowOf = vals => { const n = vals.filter(v => v !== null); return n.length > 1 ? Math.min(...n) : null; };
    const moneyRow = (label, get) => { const vals = live.map(get); const lo = lowOf(vals); return `<tr><td>${label}</td>${vals.map(v => `<td>${cmpCell(v, lo)}</td>`).join("")}</tr>`; };
    const textRow = (label, f) => `<tr><td>${label}</td>${live.map(b => `<td>${esc(b[f] || "—")}</td>`).join("")}</tr>`;
    const itemRow = ([it]) => { const vals = live.map(b => num(line(b.id, it).price)); const lo = lowOf(vals);
      return `<tr><td>${esc(it)}</td>${live.map((b,k) => { const l = line(b.id, it); if (!l.status && vals[k] === null) return "<td>—</td>";
        if (l.status === "Excluded") return `<td><span class="ex">Excluded</span></td>`;
        return `<td>${l.status === "Allowance" ? "Allowance " : ""}${vals[k] === null ? esc(l.status || "") : cmpCell(vals[k], lo)}</td>`; }).join("")}</tr>`; };
    const excl = live.map(b => ITEMS.filter(([it]) => line(b.id, it).status === "Excluded").length);
    $("cmp").innerHTML = `<thead><tr><th></th>${live.map(b => `<th>${esc(b.contractor)}</th>`).join("")}</tr></thead><tbody>
${textRow("Status","status")}
${moneyRow("Phase 1", b => num(b.phase1))}${moneyRow("Phase 2", b => num(b.phase2))}${moneyRow("Both together", b => num(b.together))}
${textRow("Could start","start_date")}${textRow("Duration","duration")}${textRow("Move-out time","move_out")}
<tr><td>Items excluded</td>${excl.map(n => `<td class="${n?"ex":""}">${n}</td>`).join("")}</tr>
<tr class="sec"><td colspan="${live.length+1}">Phase 1: shell</td></tr>${ITEMS.filter(x=>x[1]===1).map(itemRow).join("")}
<tr class="sec"><td colspan="${live.length+1}">Phase 2: finish</td></tr>${ITEMS.filter(x=>x[1]===2).map(itemRow).join("")}
<tr class="sec"><td colspan="${live.length+1}">Both phases</td></tr>${ITEMS.filter(x=>x[1]===0).map(itemRow).join("")}</tbody>`;
  }
  const doc = S.docs.find(d => d.id === "reno-package");
  $("pkg").innerHTML = doc ? `<h2>${esc(doc.title)}</h2>` + md(doc.body) : `<p class="empty">The bid package loads when you run seed.sql in Supabase.</p>`;
}

function md(src){
  const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const L = String(src).split("\n"); let h = "", i = 0;
  const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
  while (i < L.length) {
    const l = L[i];
    if (/^## /.test(l)) { h += `<h3>${inl(l.slice(3))}</h3>`; i++; }
    else if (/^\|/.test(l)) { const rows = []; while (i < L.length && /^\|/.test(L[i])) rows.push(L[i++]);
      const head = cells(rows[0]), body = rows.slice(2).map(cells);
      h += `<div class="scroll"><table class="stack"><thead><tr>${head.map(c => `<th>${inl(c)}</th>`).join("")}</tr></thead><tbody>${body.map(r => `<tr>${r.map((c,k) => `<td data-l="${esc(head[k]||"")}">${inl(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
    else if (/^- /.test(l)) { const it = []; while (i < L.length && /^- /.test(L[i])) it.push(L[i++].slice(2)); h += `<ul class="md">${it.map(x => `<li>${inl(x)}</li>`).join("")}</ul>`; }
    else if (/^\d+\. /.test(l)) { const it = []; while (i < L.length && /^\d+\. /.test(L[i])) it.push(L[i++].replace(/^\d+\. /, "")); h += `<ol class="md">${it.map(x => `<li>${inl(x)}</li>`).join("")}</ol>`; }
    else { if (l.trim()) h += `<p>${inl(l)}</p>`; i++; }
  }
  return h;
}

$("bf").addEventListener("submit", async e => {
  e.preventDefault(); const contractor = $("bc").value.trim(); if (!contractor) return;
  const row = { contractor, contact: $("bk").value.trim() };
  $("bc").value = ""; $("bk").value = "";
  await run(sb.from("bids").insert(row)); loadAll();
});
$("bids").addEventListener("click", async e => {
  const card = e.target.closest(".bid"); if (!card) return; const id = card.dataset.bid;
  if (e.target.closest(".b-lines")) { S.openBid = S.openBid === id ? null : id; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".b-del")) {
    const b = S.bids.find(x => x.id === id), ls = S.lines.filter(l => l.bid_id === id);
    document.activeElement?.blur(); S.bids = S.bids.filter(x => x.id !== id); renderAll();
    await run(sb.from("bids").delete().eq("id", id));
    if (b) toast("Removed " + b.contractor, async () => { await run(sb.from("bids").insert(b)); if (ls.length) await run(sb.from("bid_lines").insert(ls)); loadAll(); });
  }
});
$("bids").addEventListener("change", async e => {
  const card = e.target.closest(".bid"); if (!card) return; const id = card.dataset.bid;
  const el = e.target;
  if (el.classList.contains("b-ct")) {
    const b = S.bids.find(x => x.id === id); if (b) b.in_contacts = el.checked;
    document.activeElement?.blur(); renderAll();
    await run(sb.from("bids").update({ in_contacts: el.checked }).eq("id", id));
  } else if (el.dataset.bf) {
    const f = el.dataset.bf, v = el.type === "number" ? num(el.value) : el.value;
    const b = S.bids.find(x => x.id === id); if (b) b[f] = v;
    await run(sb.from("bids").update({ [f]: v }).eq("id", id));
    if (f === "status") { document.activeElement?.blur(); renderAll(); }
  } else if (el.dataset.li) {
    const item = el.dataset.li, cur = { ...line(id, item) }, f = el.dataset.lf;
    cur[f] = f === "price" ? num(el.value) : el.value;
    const row = { bid_id: id, item, status: cur.status || "", price: cur.price ?? null };
    const i = S.lines.findIndex(l => l.bid_id === id && l.item === item);
    if (i >= 0) S.lines[i] = row; else S.lines.push(row);
    await run(sb.from("bid_lines").upsert(row, { onConflict: "bid_id,item" }));
  }
});


// ---------- house purchase ----------
const LGROUPS = ["Start here","Purchase and offer","Budget and financing","Design and bids","Drawings and permits","Construction","Photos and finishes"];
$("lkg").innerHTML = opts(LGROUPS, "Purchase and offer");
const kindOf = u => /\/folders\//.test(u) ? ["folder","Folder"] : /spreadsheets/.test(u) ? ["sheet","Sheet"] : /document/.test(u) ? ["doc","Doc"] : /presentation/.test(u) ? ["doc","Slides"] : ["", "File"];
function renderPurchase(){
  const doc = S.docs.find(d => d.id === "purchase");
  if (!S.editingNotes) {
    $("pnotes").innerHTML = doc ? `<h2>${esc(doc.title)}</h2>` + md(doc.body) : `<h2>Purchase notes</h2><p class="empty">No notes yet. Tap Edit notes to add the price limit, agent, dates and decisions.</p>`;
  }
  const groups = [...new Set([...LGROUPS, ...S.links.map(l => l.grp)])];
  $("links").innerHTML = S.links.length ? groups.map(g => {
    const ls = S.links.filter(l => (l.grp || "Purchase and offer") === g).sort((a,b) => (a.sort ?? 99) - (b.sort ?? 99) || String(a.title).localeCompare(String(b.title)));
    if (!ls.length) return "";
    return `<section class="lgrp"><h4>${esc(g)}</h4><ul>${ls.map(l => { const [k, kl] = kindOf(String(l.url));
      const ok = String(l.url).startsWith("https://");
      return `<li class="lk" data-id="${esc(l.id)}">${ok ? `<a href="${esc(l.url)}" target="_blank" rel="noopener"><span class="kind ${k}">${kl}</span><span>${esc(l.title)}</span></a>` : `<span>${esc(l.title)}</span>`}<button type="button" class="x" aria-label="Remove ${esc(l.title)}">×</button></li>`; }).join("")}</ul></section>`;
  }).join("") : `<p class="empty">No documents linked yet.</p>`;
}
$("pedit").addEventListener("click", () => {
  const doc = S.docs.find(d => d.id === "purchase");
  S.editingNotes = true; $("ptext").value = doc ? doc.body : ""; $("pform").hidden = false; $("prow").hidden = true; $("pnotes").hidden = true; $("ptext").focus();
});
function closeNotes(){ S.editingNotes = false; $("pform").hidden = true; $("prow").hidden = false; $("pnotes").hidden = false; document.activeElement?.blur(); renderAll(); }
$("pcancel").addEventListener("click", closeNotes);
$("psave").addEventListener("click", async () => {
  const body = $("ptext").value, title = S.docs.find(d => d.id === "purchase")?.title || "Purchase notes";
  const i = S.docs.findIndex(d => d.id === "purchase"); const row = { id:"purchase", title, body };
  if (i >= 0) S.docs[i] = row; else S.docs.push(row);
  closeNotes();
  await run(sb.from("docs").upsert(row));
});
$("lkf").addEventListener("submit", async e => {
  e.preventDefault(); const title = $("lkt").value.trim(), url = $("lku").value.trim();
  if (!title || !url.startsWith("https://")) { status("Links need to start with https://"); return; }
  $("lkt").value = ""; $("lku").value = ""; status("");
  await run(sb.from("links").insert({ title, url, grp: $("lkg").value })); loadAll();
});
$("links").addEventListener("click", async e => {
  const x = e.target.closest(".x"); if (!x) return;
  const id = x.closest(".lk").dataset.id, l = S.links.find(r => r.id === id);
  S.links = S.links.filter(r => r.id !== id); renderPurchase();
  await run(sb.from("links").delete().eq("id", id));
  if (l) toast("Removed " + l.title, () => run(sb.from("links").insert(l)).then(loadAll));
});

// ---------- storage boxes ----------
// Each box has a number, which is also on its QR label. Scanning a label opens <app>#box=12.
// Photos go in the private inbox bucket under boxes/, so the same members-only rules apply.
const boxUrl = n => location.origin + location.pathname + "#box=" + n;
const items = b => String(b.contents || "").split("\n").map(x => x.trim()).filter(Boolean);
const bphotos = b => Array.isArray(b.photos) ? b.photos : [];
// Everything in a box: typed or spoken lines, plus named item photos. A line and a photo with the same name are one item.
function allItems(b){
  const list = items(b).map(name => ({ name, path:null }));
  for (const p of bphotos(b)) {
    const n = String(p.name || "").trim(); if (!n) continue;
    const same = list.find(x => !x.path && x.name.toLowerCase() === n.toLowerCase());
    if (same) same.path = p.path; else list.push({ name:n, path:p.path });
  }
  return list;
}
const words = q => String(q).toLowerCase().replace(/^#|\bbox\b\s*/g, " ").split(/\s+/).filter(Boolean);
function hit(b, ws){
  const hay = [b.room, b.spot, b.contents, ...bphotos(b).map(p => p.name || "")].join("\n").toLowerCase();
  return ws.every(w => hay.includes(w) || (/^\d+$/.test(w) && String(b.num) === w));
}
// Highlight search words. Split the raw text first, then escape each piece, so marks never land inside an escape.
function mark(text, ws){
  const ok = ws.filter(w => w.length > 1).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!ok.length) return esc(text);
  return String(text ?? "").split(new RegExp(`(${ok.join("|")})`, "gi")).map((part, i) => i % 2 ? `<mark>${esc(part)}</mark>` : esc(part)).join("");
}

// Remember a scanned box number across the sign-in redirect, which drops the #box= part.
function readJump(){
  const m = /box=(\d+)/.exec(location.hash);
  if (m) { sessionStorage.setItem("hb-box", m[1]); history.replaceState(null, "", location.pathname + location.search); }
}
readJump();
addEventListener("hashchange", () => { readJump(); if (started) takeJump(); });
function takeJump(){
  const n = Number(sessionStorage.getItem("hb-box")); if (!n) return;
  sessionStorage.removeItem("hb-box");
  showView("reno"); showR("boxes");
  S.bxq = ""; $("bxq").value = ""; S.bxroom = "All"; setMode("boxes");
  const b = S.boxes.find(x => x.num === n);
  S.jump = b ? null : n; S.openBox = b ? b.id : null;
  document.activeElement?.blur(); renderBoxes();
  if (b) { if (b.unpacked) $("bxdone").open = true; document.querySelector(`.box[data-id="${CSS.escape(b.id)}"]`)?.scrollIntoView({ block:"start" }); }
}

function boxCard(b, ws){
  const open = S.openBox === b.id, it = allItems(b).map(x => x.name), ph = bphotos(b);
  const matched = ws.length ? it.filter(x => ws.some(w => x.toLowerCase().includes(w))) : [];
  const shown = matched.length ? matched : it;
  const where = [b.room, b.spot].filter(Boolean);
  return `<article class="box${b.unpacked ? " unp" : ""}" data-id="${esc(b.id)}">
<button type="button" class="bxhd" aria-expanded="${open}"><span class="bxn">${esc(b.num)}</span><span class="bxw">${where.length ? where.map((x, i) => i ? `<span>${mark(x, ws)}</span>` : `<b>${mark(x, ws)}</b>`).join("") : `<span class="mut">No room yet</span>`}</span><span class="bxct">${it.length} item${it.length === 1 ? "" : "s"}</span></button>
${!open ? (shown.length ? `<p class="bxc">${shown.slice(0, 12).map(x => mark(x, ws)).join(", ")}${shown.length > 12 ? `, and ${shown.length - 12} more` : ""}</p>` : it.length ? "" : `<p class="bxc mut">Nothing listed yet. Tap to add what's inside.</p>`) : ""}
${ph.length ? `<div class="bxph${open ? " big" : ""}">${ph.map((p, i) => `<figure class="ph"><a data-path="${esc(p.path)}" target="_blank" rel="noopener"><img alt="${esc(p.name || `Photo ${i + 1} of box ${b.num}`)}" data-path="${esc(p.path)}"></a>${open
  ? `<button type="button" class="bx-px" data-i="${i}" aria-label="Remove photo ${i + 1}">×</button><div class="pn"><input data-pn="${i}" value="${esc(p.name || "")}" placeholder="What is this?" aria-label="Name of photo ${i + 1}"><button type="button" class="sec bx-pmic" data-i="${i}" aria-label="Say the name of photo ${i + 1}">🎤</button></div>`
  : p.name ? `<figcaption>${mark(p.name, ws)}</figcaption>` : ""}</figure>`).join("")}</div>` : ""}
${open ? `<div class="edit">
<div class="g"><label>Room<input data-bx="room" list="bxroomlist" value="${esc(b.room || "")}" placeholder="e.g. Kitchen"></label>
<label>Where it's kept<input data-bx="spot" value="${esc(b.spot || "")}" placeholder="e.g. Garage, shelf 2"></label></div>
<label>What's inside (one item per line)<textarea data-bx="contents" rows="${Math.max(5, Math.min(14, it.length + 2))}" placeholder="Baby monitor&#10;Winter coats&#10;Passports folder">${esc(b.contents || "")}</textarea></label>
<div class="row"><button type="button" class="sec bx-mic" aria-pressed="false">🎤 Say items</button>
<label class="file">📷 Add item photos<input type="file" class="bx-f" accept="image/*" multiple></label>
<label class="chk"><input type="checkbox" data-bx="unpacked"${b.unpacked ? " checked" : ""}> Unpacked</label>
<button type="button" class="sec bx-print">Print this label</button></div>
<div class="acts"><button type="button" class="bx-del">Delete box</button><button type="button" class="bx-cls">Done</button></div></div>` : ""}
</article>`;
}

function renderBoxes(){
  if (S.boxesMissing) {
    $("boxes").innerHTML = `<p class="empty">Boxes needs a one-time setup in Supabase before it can save anything. Run the boxes part of schema.sql in the SQL Editor, then reopen the app.</p>`;
    $("bxrooms").innerHTML = ""; $("bxsum").textContent = ""; $("bxjump").innerHTML = ""; $("boxes2").innerHTML = ""; $("bxdn").textContent = "0";
    return;
  }
  const rooms = [...new Set(S.boxes.map(b => (b.room || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (S.bxroom !== "All" && !rooms.includes(S.bxroom)) S.bxroom = "All";
  $("bxrooms").innerHTML = rooms.length > 1 ? ["All", ...rooms].map(r => `<button type="button" data-room="${esc(r)}" aria-pressed="${r === S.bxroom}">${r === "All" ? "All rooms" : esc(r)}</button>`).join("") : "";
  if (!$("bxroomlist")) document.body.insertAdjacentHTML("beforeend", `<datalist id="bxroomlist"></datalist>`);
  $("bxroomlist").innerHTML = rooms.map(r => `<option value="${esc(r)}">`).join("");

  const ws = words(S.bxq);
  // A bare number, "box 12" or "#12" finds that box; anything else searches rooms, places and contents.
  const only = /^\s*(box\s*|#)?(\d+)\s*$/i.exec(S.bxq);
  const vis = S.boxes.filter(b => (S.bxroom === "All" || (b.room || "").trim() === S.bxroom)
    && (!ws.length || (only ? b.num === Number(only[2]) : hit(b, ws)) || b.id === S.openBox));
  const packed = vis.filter(b => !b.unpacked), done = vis.filter(b => b.unpacked);
  const total = S.boxes.filter(b => !b.unpacked).length;
  $("bxsum").textContent = ws.length
    ? (vis.length ? `${vis.length} box${vis.length === 1 ? "" : "es"} match "${S.bxq.trim()}"` : `No box has "${S.bxq.trim()}" in it yet.`)
    : S.boxes.length ? `${total} packed box${total === 1 ? "" : "es"}${S.bxroom !== "All" ? " in " + S.bxroom : ""}. Tap a box to see or change what's inside.` : "";
  $("bxjump").innerHTML = S.jump ? `<div class="card bxnew"><b>Box ${esc(S.jump)} isn't set up yet.</b><div class="row"><button type="button" id="bxmk">Set up box ${esc(S.jump)}</button><button type="button" class="sec" id="bxno">Not now</button></div></div>` : "";
  $("bxdone").classList.toggle("off", S.bxmode === "items");
  if (S.bxmode === "items") {
    // Every item in every box, A to Z, each pointing at its box. A number search still narrows to that box.
    const list = [];
    for (const b of vis) for (const it of allItems(b)) if (only || !ws.length || ws.every(w => it.name.toLowerCase().includes(w) || [b.room, b.spot].join(" ").toLowerCase().includes(w))) list.push([it, b]);
    list.sort((x, y) => x[0].name.localeCompare(y[0].name, undefined, { sensitivity:"base" }) || x[1].num - y[1].num);
    $("bxsum").textContent = list.length ? `${list.length} item${list.length === 1 ? "" : "s"}${ws.length ? ` match "${S.bxq.trim()}"` : ""}. Tap one to open its box.` : ws.length ? `No item matches "${S.bxq.trim()}".` : "No items listed yet.";
    $("boxes").innerHTML = list.length ? `<ul class="bxitems">${list.map(([it, b]) => `<li><button type="button" class="bxi" data-id="${esc(b.id)}">${it.path ? `<img alt="" data-path="${esc(it.path)}">` : `<span class="noimg"></span>`}<span>${mark(it.name, ws)}</span><span class="bxin${b.unpacked ? " unp" : ""}">Box ${esc(b.num)}${b.room ? " · " + esc(b.room) : ""}${b.unpacked ? " · unpacked" : ""}</span></button></li>`).join("")}</ul>` : "";
    for (const el of $("r-boxes").querySelectorAll("[data-path]")) signed(el.dataset.path).then(u => { if (u.startsWith("https://")) el[el.tagName === "IMG" ? "src" : "href"] = u; });
    return;
  }
  $("boxes").innerHTML = packed.length ? packed.map(b => boxCard(b, ws)).join("")
    : !S.boxes.length ? `<p class="empty">No boxes yet. Tap "+ New box", or print labels below and scan one to start.</p>` : ws.length ? "" : `<p class="empty">Everything here is unpacked.</p>`;
  $("boxes2").innerHTML = done.map(b => boxCard(b, ws)).join("");
  $("bxdn").textContent = done.length; $("bxdone").hidden = !done.length;
  if (ws.length && done.length) $("bxdone").open = true;
  for (const el of $("r-boxes").querySelectorAll("[data-path]")) signed(el.dataset.path).then(u => { if (u.startsWith("https://")) el[el.tagName === "IMG" ? "src" : "href"] = u; });
}

async function newBox(num){
  num = num || Math.max(0, ...S.boxes.map(b => b.num)) + 1;
  const made = await run(sb.from("boxes").insert({ num }).select().single());
  if (!made) return;
  S.boxes.push(made); S.jump = null; S.openBox = made.id; S.bxq = ""; $("bxq").value = "";
  renderBoxes();
  document.querySelector(`.box[data-id="${CSS.escape(made.id)}"] [data-bx=room]`)?.focus();
}
$("bxadd").addEventListener("click", () => { setMode("boxes"); newBox(); });
function setMode(m){ S.bxmode = m; for (const x of $("bxmode").children) x.setAttribute("aria-pressed", x.dataset.m === m); }
$("bxmode").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { setMode(b.dataset.m); renderBoxes(); } });

// ---------- say items out loud ----------
// Uses the phone's built-in speech recognition where the browser has it (free). Say "next" or "comma" between items.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
function stopMic(){ if (rec) { const r = rec; rec = null; try { r.stop(); } catch {} } for (const b of document.querySelectorAll(".bx-mic")) { b.setAttribute("aria-pressed", "false"); b.textContent = "🎤 Say items"; } for (const b of document.querySelectorAll(".bx-pmic")) { b.setAttribute("aria-pressed", "false"); b.textContent = "🎤"; } }
function startMic(id, btn){
  const pi = btn.dataset.i, one = pi !== undefined;
  const ta = one ? btn.closest(".pn").querySelector("input") : btn.closest(".box").querySelector("[data-bx=contents]");
  if (!SR) {
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    status(one ? "Tap the microphone on your keyboard and say what it is." : 'Tap the microphone on your keyboard and say each item. Say "new line" between items.');
    return;
  }
  stopMic(); status("");
  const r = new SR(); rec = r;
  r.lang = navigator.language || "en-US"; r.continuous = true; r.interimResults = false;
  r.continuous = !one;
  btn.setAttribute("aria-pressed", "true"); btn.textContent = one ? "■" : "■ Stop listening";
  r.onresult = e => {
    const said = [...e.results].slice(e.resultIndex).filter(x => x.isFinal).map(x => x[0].transcript).join(", ");
    if (one) { const v = cap(said.trim().replace(/\.$/, "")); if (!v) return; ta.value = v; namePhoto(id, Number(pi), v); return; }
    const add = said.split(/\s*(?:,|\bnext\b|\bcomma\b|\bnew line\b|\.)\s*/i).map(x => x.trim()).filter(Boolean).map(cap);
    if (!add.length) return;
    ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, "") + "\n" : "") + add.join("\n");
    ta.rows = Math.max(ta.rows, Math.min(14, ta.value.split("\n").length + 2));
    saveBox(id, { contents: ta.value });
  };
  r.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed") status("The app needs microphone permission. Allow it in your browser settings, or use the mic on your keyboard."); };
  r.onend = () => { if (rec === r) stopMic(); };
  try { r.start(); } catch { stopMic(); }
}
$("bxjump").addEventListener("click", e => {
  if (e.target.closest("#bxmk")) newBox(S.jump);
  else if (e.target.closest("#bxno")) { S.jump = null; renderBoxes(); }
});
$("bxq").addEventListener("input", () => { S.bxq = $("bxq").value; renderBoxes(); });
$("bxrooms").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.bxroom = b.dataset.room; renderBoxes(); } });

function namePhoto(id, i, name){
  const b = S.boxes.find(x => x.id === id); if (!b || !bphotos(b)[i]) return;
  saveBox(id, { photos: bphotos(b).map((p, k) => k === i ? { ...p, name: name.trim() } : p) });
}
// Phone photos are 3-5 MB. Shrink them to about 1600 px wide JPEGs (around 200-400 KB) so thousands fit in Supabase's free storage.
async function shrink(file){
  try {
    const bmp = await createImageBitmap(file, { imageOrientation:"from-image" });
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    const out = await new Promise(r => c.toBlob(r, "image/jpeg", 0.8));
    return out && out.size < file.size ? out : file;
  } catch { return file; }
}
async function saveBox(id, patch){
  const b = S.boxes.find(x => x.id === id); if (!b) return;
  Object.assign(b, patch);
  await run(sb.from("boxes").update(patch).eq("id", id));
}
$("boxes").addEventListener("click", e => {
  const it = e.target.closest(".bxi"); if (!it) return;
  const b = S.boxes.find(x => x.id === it.dataset.id); if (!b) return;
  setMode("boxes"); S.bxq = ""; $("bxq").value = ""; S.bxroom = "All"; S.openBox = b.id;
  if (b.unpacked) $("bxdone").open = true;
  renderBoxes(); document.querySelector(`.box[data-id="${CSS.escape(b.id)}"]`)?.scrollIntoView({ block:"start" });
});
for (const root of [$("boxes"), $("boxes2")]) {
  root.addEventListener("click", async e => {
    const card = e.target.closest(".box"); if (!card) return; const id = card.dataset.id;
    const b = S.boxes.find(x => x.id === id); if (!b) return;
    if (e.target.closest(".bx-mic, .bx-pmic")) { const btn = e.target.closest(".bx-mic, .bx-pmic"); if (btn.getAttribute("aria-pressed") === "true") stopMic(); else startMic(id, btn); return; }
    if (e.target.closest(".bxhd") || e.target.closest(".bx-cls")) stopMic();
    if (e.target.closest(".bxhd")) { S.openBox = S.openBox === id ? null : id; document.activeElement?.blur(); renderAll(); }
    else if (e.target.closest(".bx-cls")) { S.openBox = null; document.activeElement?.blur(); renderAll(); }
    else if (e.target.closest(".bx-print")) printLabels([b.num]);
    else if (e.target.closest(".bx-px")) {
      const i = Number(e.target.closest(".bx-px").dataset.i), p = bphotos(b)[i]; if (!p) return;
      if (!confirm("Remove this photo?")) return;
      document.activeElement?.blur();
      await saveBox(id, { photos: bphotos(b).filter((_, k) => k !== i) }); renderAll();
      await sb.storage.from("inbox").remove([p.path]);
    } else if (e.target.closest(".bx-del")) {
      if (!confirm(`Delete box ${b.num} and its list?`)) return;
      S.openBox = null; document.activeElement?.blur();
      S.boxes = S.boxes.filter(x => x.id !== id); renderAll();
      await run(sb.from("boxes").delete().eq("id", id));
      toast("Deleted box " + b.num, () => run(sb.from("boxes").insert(b)).then(loadAll));
    }
  });
  root.addEventListener("change", async e => {
    const card = e.target.closest(".box"); if (!card) return; const id = card.dataset.id;
    const el = e.target;
    if (el.classList.contains("bx-f")) {
      const files = [...el.files]; if (!files.length) return;
      status("Uploading…"); const added = [];
      for (const f of files) {
        const img = await shrink(f), jpg = img.type === "image/jpeg";
        const ext = jpg ? "jpg" : (f.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "jpg";
        const path = "boxes/" + crypto.randomUUID() + "." + ext;
        const { error } = await sb.storage.from("inbox").upload(path, img, { contentType: img.type || "image/jpeg" });
        if (error) { fail(error); continue; }
        added.push({ path, name:"", at: new Date().toISOString() });
      }
      status("");
      const b = S.boxes.find(x => x.id === id);
      if (b && added.length) {
        const first = bphotos(b).length;
        document.activeElement?.blur(); await saveBox(id, { photos: [...bphotos(b), ...added] }); renderAll();
        // Jump to the first new photo's name box so naming each item is the next step.
        document.querySelector(`.box[data-id="${CSS.escape(id)}"] [data-pn="${first}"]`)?.focus();
        status(added.length > 1 ? "Give each photo a name so you can search for it." : "");
      }
    } else if (el.dataset.pn !== undefined) {
      namePhoto(id, Number(el.dataset.pn), el.value);
    } else if (el.dataset.bx === "unpacked") {
      document.activeElement?.blur(); await saveBox(id, { unpacked: el.checked });
      if (el.checked) { S.openBox = null; toast("Box marked unpacked"); }
      renderAll();
    } else if (el.dataset.bx) {
      await saveBox(id, { [el.dataset.bx]: el.value.trim() ? el.value : "" });
    }
  });
}

// ---------- QR labels ----------
// Labels open on their own page (labels.html) and print from there. Phones, and an iPhone home-screen app
// in particular, won't print from inside the app, so printing in place did nothing for them.
function printLabels(nums){
  const range = nums.length > 1 && nums.every((n, i) => n === nums[0] + i) ? nums[0] + "-" + nums[nums.length - 1] : nums.join(",");
  const p = new URLSearchParams({ b: boxUrl("").replace(/#box=$/, ""), n: range });
  for (const n of nums) { const b = S.boxes.find(x => x.num === n); if (b && b.room) p.set("r" + n, b.room); }
  const w = window.open("labels.html?v=14#" + p.toString(), "_blank");
  if (!w) status("Your browser blocked the label page. Allow pop-ups for this app and try again.");
}
$("lbgo").addEventListener("click", () => {
  const a = Math.max(1, parseInt($("lbf").value, 10) || 1), z = Math.max(a, parseInt($("lbt").value, 10) || a);
  if (z - a > 299) { status("Print up to 300 labels at a time."); return; }
  status(""); printLabels(Array.from({ length: z - a + 1 }, (_, i) => a + i));
});

// ---------- holidays: gift lists ----------
// A gift can be a surprise: hidden_from lists the members who must not see it, and the database's
// rules leave it out of everything they load. So nothing here has to hide it; it's simply never sent.
const GSTAT = [["idea","Idea"],["watching","Watching price"],["bought","Bought"],["shipped","Shipped"],["arrived","Arrived"],["wrapped","Wrapped"],["given","Given"]];
const GBOUGHT = new Set(["bought","shipped","arrived","wrapped","given"]);
const GGROUPS = ["Family","Friends","Colleagues","Direct reports"];
const CARRIER = { USPS:"https://tools.usps.com/go/TrackConfirmAction?tLabels=", UPS:"https://www.ups.com/track?tracknum=", FedEx:"https://www.fedex.com/fedextrack/?trknbr=", DHL:"https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=", Amazon:"https://www.amazon.com/gp/your-account/order-history", Other:"" };
const gcolor = k => ({idea:"#9aa6a0",watching:"#c9a227",bought:"#2f6fb0",shipped:"#7a5bb5",arrived:"#1e8a6e",wrapped:"#b3243b",given:"#5f6675"}[k] || "#9aa6a0");
const glabel = k => (GSTAT.find(x => x[0] === k) || GSTAT[0])[1];
const gcost = g => num(g.paid) ?? num(g.est) ?? 0;
const usd = n => "$" + Math.round(n || 0).toLocaleString();
const mname = m => m.name || String(m.email).split("@")[0];
const myName = () => { const m = S.members.find(x => String(x.email).toLowerCase() === S.me); return m && m.name; };
// People, not emails: one person can have more than one email on the members list, and hiding from them covers all of them.
function people(){
  const me = myName(), map = new Map();
  for (const m of S.members) {
    const e = String(m.email).toLowerCase(), n = mname(m);
    if (e === S.me || (me && n === me)) continue;
    if (!map.has(n)) map.set(n, []); map.get(n).push(e);
  }
  return [...map].map(([name, emails]) => ({ name, emails }));
}
const checkedEmails = root => [...root.querySelectorAll("input:checked")].flatMap(x => x.value.split(","));
const namesFor = list => people().filter(p => p.emails.some(e => list.includes(e))).map(p => p.name).join(" and ");
function toggleHidden(list, value, on){ const set = new Set(list || []); for (const e of value.split(",")) on ? set.add(e) : set.delete(e); return [...set]; }
function secretBoxes(cls, checked, label){
  return people().map(p => `<label class="chk"><input type="checkbox" class="${cls}" value="${esc(p.emails.join(","))}"${p.emails.every(e => checked.includes(e)) ? " checked" : ""}> 🔒 ${label || "Hide from"} ${esc(p.name)}</label>`).join("");
}
function hiddenLabel(g){
  const h = [...new Set((g.hidden_from || []).map(e => S.members.find(m => String(m.email).toLowerCase() === e)).filter(Boolean).map(mname))];
  return h.length ? "Secret from " + h.join(" and ") : (g.hidden_from || []).length ? "Secret" : "";
}
function giftRow(g){
  const open = S.gopen === g.id, secret = hiddenLabel(g);
  const tags = [`<span>${esc(glabel(g.status))}</span>`];
  if (g.shop) tags.push(`<span>${esc(g.shop)}</span>`);
  if (g.tracking) tags.push(`<span>Tracking ${esc(g.carrier || "")}</span>`);
  if (g.eta && days(g.eta) >= 0 && !["arrived","wrapped","given"].includes(g.status)) tags.push(`<span>Arrives ${esc(fmt(g.eta))}</span>`);
  if ((g.receipts || []).length) tags.push(`<span>${g.receipts.length} receipt${g.receipts.length > 1 ? "s" : ""}</span>`);
  if (secret) tags.push(`<span class="gfsec">🔒 ${esc(secret)}</span>`);
  const link = fixUrl(g.link);
  const track = CARRIER[g.carrier] && (g.tracking || g.carrier === "Amazon") ? CARRIER[g.carrier] + (g.carrier === "Amazon" ? "" : encodeURIComponent(g.tracking)) : "";
  return `<li class="gf${open ? " open" : ""}" data-id="${esc(g.id)}" style="--c:${gcolor(g.status)}">
<button type="button" class="gfhd" aria-expanded="${open}"><i class="sdot"></i><span><b>${esc(g.gift || "Untitled gift")}</b><span class="meta">${tags.join("")}</span></span><span class="gfp">${esc(usd(gcost(g)))}<small>${num(g.paid) !== null ? "paid" : "est."}</small></span></button>
${!open && link ? `<a class="gflink" href="${esc(link)}" target="_blank" rel="noopener">View item ↗</a>` : ""}
${open ? `<div class="edit">
<label>Gift<input data-g="gift" value="${esc(g.gift)}"></label>
<label>Status<select data-g="status">${GSTAT.map(([k, l]) => `<option value="${k}"${k === g.status ? " selected" : ""}>${l}</option>`).join("")}</select></label>
<div class="g"><label>For<input data-g="person" value="${esc(g.person)}" list="gfpeople"></label>
<label>Group<select data-g="grp">${opts([...new Set([...GGROUPS, g.grp])], g.grp)}</select></label></div>
<div class="g3"><label>Estimate<input data-g="est" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(g.est ?? "")}"></label>
<label>Budget<input data-g="budget" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(g.budget ?? "")}"></label>
<label>Paid<input data-g="paid" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(g.paid ?? "")}"></label></div>
<label>Item link<input data-g="link" type="url" inputmode="url" placeholder="https://…" value="${esc(g.link || "")}"></label>
${link ? `<a class="gflink" href="${esc(link)}" target="_blank" rel="noopener">Open link ↗</a>` : ""}
<div class="g"><label>Bought from<input data-g="shop" value="${esc(g.shop || "")}"></label>
<label>Order number<input data-g="order_no" value="${esc(g.order_no || "")}"></label>
<label>Carrier<select data-g="carrier"><option value="">Choose…</option>${Object.keys(CARRIER).map(k => `<option${k === g.carrier ? " selected" : ""}>${k}</option>`).join("")}</select></label>
<label>Tracking number<input data-g="tracking" value="${esc(g.tracking || "")}"></label>
<label>Expected delivery<input data-g="eta" type="date" value="${esc(g.eta || "")}"></label></div>
${track ? `<a class="gflink" href="${esc(track)}" target="_blank" rel="noopener">Track with ${esc(g.carrier)} ↗</a>` : ""}
<label>Notes<textarea data-g="notes" rows="3">${esc(g.notes || "")}</textarea></label>
<div class="attbox"><span class="lbl">Receipts</span>${(g.receipts || []).length ? `<ul class="atts">${g.receipts.map((r, i) => `<li><a data-gpath="${esc(r.path)}" target="_blank" rel="noopener">📎 ${esc(r.name || "Receipt")}</a><button type="button" class="att-x gf-rx" data-i="${i}" aria-label="Remove ${esc(r.name || "receipt")}">×</button></li>`).join("")}</ul>` : ""}
<div class="attadd"><label class="file">Add receipt<input type="file" class="gf-f" accept="image/*,application/pdf" multiple></label></div></div>
<div class="gfsecret">${secretBoxes("gf-hide", g.hidden_from || [], "Keep secret from")}</div>
<div class="acts"><button type="button" class="gf-del">Delete</button><button type="button" class="gf-cls">Close</button></div></div>` : ""}
</li>`;
}
const OCICON = { holiday:"🎁", birthday:"🎂", anniversary:"💍", family:"🎉" };
const ocIcon = o => /christmas/i.test(o.name) ? "🎄" : /diwali/i.test(o.name) ? "🪔" : OCICON[o.kind] || "🎁";
const OCKINDS = [["holiday","Holiday"],["birthday","Birthday"],["anniversary","Anniversary"],["family","Family dates (many people)"]];
// The next time a month-day comes round, this year or next.
function nextMD(md){ const y = new Date().getFullYear(), d = y + "-" + md; return days(d) >= 0 ? d : (y + 1) + "-" + md; }
const ocEntries = o => (Array.isArray(o.dates) ? o.dates : []).filter(e => e && e.who && /^\d\d-\d\d$/.test(e.md || "")).map(e => ({ ...e, next: nextMD(e.md) })).sort((a, b) => a.next.localeCompare(b.next));
// Holidays like Diwali move each year: their dates are listed one per year in o.dates ([{date:"YYYY-MM-DD"}]).
const ocMoving = o => o.kind !== "family" && Array.isArray(o.dates) && o.dates.length > 0;
const movingDates = o => (o.dates || []).map(d => d && d.date).filter(Boolean).sort();
function ocNext(o){
  if (o.kind === "family") return ocEntries(o)[0]?.next || null;
  if (ocMoving(o)) return movingDates(o).find(d => days(d) >= 0) || null;
  if (!o.date) return null;
  return o.yearly ? nextMD(o.date.slice(5)) : o.date;
}
// Gifts for a yearly card belong to one year, so each year starts fresh and past years stay viewable.
const ocYearly = o => o.yearly || ocMoving(o);
const ocCycle = o => Number((ocNext(o) || String(new Date().getFullYear())).slice(0, 4));
const giftYear = (g, o) => g.year ?? ocCycle(o);
function cycleGifts(o, year){
  const gs = S.gifts.filter(g => g.occasion_id === o.id);
  if (o.kind === "family") return gs.filter(g => (g.year ?? 9999) >= new Date().getFullYear());
  return ocYearly(o) ? gs.filter(g => giftYear(g, o) === (year ?? ocCycle(o))) : gs;
}
const ocSort = (a, b) => { const r = o => { const d = ocNext(o); return !d ? [1, 0] : days(d) >= 0 ? [0, days(d)] : [2, -days(d)]; };
  const [x, y] = [r(a), r(b)]; return x[0] - y[0] || x[1] - y[1] || a.name.localeCompare(b.name); };
const soon = d => { const n = days(d); return n === 0 ? "today" : n === 1 ? "tomorrow" : n > 0 ? `in ${n} days` : ""; };
function whenText(o){
  const d = ocNext(o); if (!d) return ocMoving(o) ? "Add this year's date" : "";
  if (o.kind === "family") { const e = ocEntries(o)[0]; return `Next: ${e.who} · ${fmt(d)} · ${soon(d)}`; }
  return [fmt(d), soon(d)].filter(Boolean).join(" · ");
}
function renderTiles(){
  const tiles = [...S.occs].sort(ocSort).map(o => {
    const gs = cycleGifts(o), bought = gs.filter(g => GBOUGHT.has(g.status)).length;
    const spent = gs.filter(g => GBOUGHT.has(g.status)).reduce((s, g) => s + gcost(g), 0), sec = hiddenLabel(o);
    const nx = ocNext(o) || (ocMoving(o) ? "x" : null), past = nx && nx !== "x" && days(nx) < 0;
    return `<button type="button" class="gftile${past ? " past" : ""}${sec ? " sec" : ""}" data-oc="${esc(o.id)}">
<span class="gfti">${ocIcon(o)}</span><b>${esc(o.name)}</b>${nx ? `<span class="gftw">${esc(whenText(o))}</span>` : ""}${ocYearly(o) && o.kind !== "family" ? `<span class="gftw">Every year</span>` : ""}${o.kind === "family" ? `<span class="gftw">${ocEntries(o).length} dates through the year</span>` : ""}
<span class="gfts">${gs.length ? `${bought} of ${gs.length} bought · ${esc(usd(spent))} spent` : "No gifts yet"}</span>${sec ? `<span class="gfsec">🔒 ${esc(sec)}</span>` : ""}</button>`;
  });
  $("gftiles").innerHTML = tiles.join("") + `<button type="button" class="gftile add" id="ocnew"><span class="gfti">＋</span><b>Add a holiday or birthday</b></button>`;
}
function renderOcSecret(auto){
  const who = auto ? $("ocn").value.toLowerCase() : "";
  const prev = checkedEmails($("ocsecret"));
  // A birthday named for the other person starts out hidden from them.
  const pick = people().filter(p => who.includes(p.name.toLowerCase())).flatMap(p => p.emails);
  $("ocsecret").innerHTML = secretBoxes("oc-hide", [...prev, ...pick]);
}
function renderGifts(){
  $("gfsetup").hidden = !S.giftsMissing;
  if (S.giftsMissing) { $("gfmain").hidden = true; $("gfhome").hidden = true; return; }
  const o = S.occs.find(x => x.id === S.oc);
  if (!o) S.oc = null;
  $("gfhome").hidden = !!o; $("gfmain").hidden = !o;
  if (!o) { renderTiles(); return; }
  $("gftitle").textContent = ocIcon(o) + " " + o.name;
  $("gfwhen").textContent = [whenText(o), hiddenLabel(o) && "🔒 " + hiddenLabel(o)].filter(Boolean).join("  ");
  const fam = o.kind === "family", ents = ocEntries(o);
  $("gfsetb").innerHTML = `<label>Name<input data-oc="name" value="${esc(o.name)}"></label>
${fam ? "" : `<div class="g">${ocMoving(o) ? "" : `<label>Date<input data-oc="date" type="date" value="${esc(o.date || "")}"></label>`}
<label>Kind<select data-oc="kind">${OCKINDS.slice(0, 3).map(([k, l]) => `<option value="${k}"${o.kind === k ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
<label class="chk"><input type="checkbox" data-oc="yearly"${ocYearly(o) ? " checked" : ""}> Comes back every year</label>
${ocYearly(o) ? `<label class="chk"><input type="checkbox" data-oc="moving"${ocMoving(o) ? " checked" : ""}> Date changes every year (like Diwali)</label>` : ""}
${ocMoving(o) ? `<div class="mvd"><span class="lbl">Dates by year</span><ul class="atts">${movingDates(o).map(d => `<li><a>${esc(fmt(d))}</a><button type="button" class="att-x mv-x" data-d="${esc(d)}" aria-label="Remove ${esc(fmt(d))}">×</button></li>`).join("")}</ul>
<div class="attadd"><input type="date" id="mvd" aria-label="Add a date"><button type="button" class="sec mv-add">Add date</button></div></div>` : ""}`}
<div class="gfsecret">${secretBoxes("oc-sethide", o.hidden_from || [])}</div>
<p class="hint">Hiding it hides every gift in it too.</p>
<div class="acts"><button type="button" class="oc-del">Delete with all its gifts</button></div>`;
  // Family card: everyone's dates through the year, soonest first, with a quick way to add a gift for each.
  $("gfdates").hidden = !fam;
  if (fam) $("gfdates").innerHTML = `<h3 class="gfgt">Coming up</h3><ul class="fdl">${ents.map(e => { const n = cycleGifts(o).filter(g => g.person === e.who).length;
    return `<li class="fd"><span class="fdi">${e.kind === "anniversary" ? "💍" : "🎂"}</span><span class="fdw"><b>${esc(e.who)}</b><span>${esc(fmt(e.next))} · ${esc(soon(e.next))}${n ? ` · ${n} gift${n === 1 ? "" : "s"}` : ""}</span></span>
<button type="button" class="sec fd-gift" data-p="${esc(e.who)}">+ Gift</button><button type="button" class="fd-x" data-md="${esc(e.md)}" data-who="${esc(e.who)}" aria-label="Remove ${esc(e.who)}">×</button></li>`; }).join("")}</ul>
<form class="fdadd card" id="fdadd"><input id="fdw" placeholder="Name, e.g. Grandma" aria-label="Whose date" required><input id="fdd" type="date" aria-label="Date" required>
<select id="fdk" aria-label="Kind"><option value="birthday">Birthday</option><option value="anniversary">Anniversary</option></select><button>Add date</button></form>`;
  const yrs = ocYearly(o) && !fam ? [...new Set([ocCycle(o), ...S.gifts.filter(g => g.occasion_id === o.id).map(g => giftYear(g, o))])].sort((a, b) => b - a) : [];
  if (S.oc !== S.gyearFor) { S.gyear = null; S.gyearFor = S.oc; }
  const yr = S.gyear ?? ocCycle(o);
  $("gfyears").innerHTML = yrs.length > 1 ? yrs.map(y => `<button type="button" data-y="${y}" aria-pressed="${y === yr}">${y}${y === ocCycle(o) ? " (this one)" : ""}</button>`).join("") : "";
  const all = cycleGifts(o, yr);
  const people = [...new Set(all.map(g => g.person))];
  $("gfpeople").innerHTML = [...new Set([...people, ...S.gifts.map(g => g.person), ...S.members.map(m => m.name).filter(Boolean)])].map(p => `<option value="${esc(p)}">`).join("");
  $("gfgr").innerHTML = opts(GGROUPS, $("gfgr").value || "Family");
  renderSecretAdd();
  const budget = all.reduce((s, g) => s + (num(g.budget) || 0), 0), planned = all.reduce((s, g) => s + gcost(g), 0);
  const spent = all.filter(g => GBOUGHT.has(g.status)).reduce((s, g) => s + gcost(g), 0), bought = all.filter(g => GBOUGHT.has(g.status)).length;
  $("gfsum").innerHTML = all.length ? `<div><b>${esc(usd(spent))}</b><span>Spent</span></div><div><b>${esc(usd(planned))}</b><span>Planned</span></div>${budget ? `<div><b>${esc(usd(budget))}</b><span>Budget</span></div>` : ""}<div><b>${bought}/${all.length}</b><span>Bought, for ${people.length} ${people.length === 1 ? "person" : "people"}</span></div>` : "";
  $("gfstat").innerHTML = all.length ? GSTAT.map(([k, l]) => { const n = all.filter(g => g.status === k).length; return n ? `<button type="button" data-s="${k}" aria-pressed="${S.gstat === k}" style="--c:${gcolor(k)}">${l} ${n}</button>` : ""; }).join("") : "";
  const groups = [...new Set([...GGROUPS, ...all.map(g => g.grp)])].filter(x => all.some(g => g.grp === x));
  if (S.ggrp !== "All" && !groups.includes(S.ggrp)) S.ggrp = "All";
  $("gfgrp").innerHTML = groups.length > 1 ? ["All", ...groups].map(x => `<button type="button" data-gr="${esc(x)}" aria-pressed="${x === S.ggrp}">${x === "All" ? "All groups" : esc(x)}</button>`).join("") : "";
  const vis = all.filter(g => (S.ggrp === "All" || g.grp === S.ggrp) && (!S.gstat || g.status === S.gstat || g.id === S.gopen));
  const sort = (a, b) => (num(a.sort) ?? 1e9) - (num(b.sort) ?? 1e9) || String(a.created_at).localeCompare(String(b.created_at));
  let h = "";
  for (const gr of groups) {
    const inG = vis.filter(g => g.grp === gr).sort(sort); if (!inG.length) continue;
    h += `<h3 class="gfgt">${esc(gr)}</h3>`;
    for (const p of [...new Set(inG.map(g => g.person))]) {
      const items = inG.filter(g => g.person === p), every = all.filter(g => g.person === p);
      const pb = every.reduce((s, g) => s + (num(g.budget) || 0), 0), pp = every.reduce((s, g) => s + gcost(g), 0);
      const secret = items.every(g => (g.hidden_from || []).length);
      h += `<section class="gfperson${secret ? " sec" : ""}"><div class="gfph"><b>${esc(p)}</b>${secret ? `<span class="gfsec">🔒 Surprise</span>` : ""}<span class="${pb && pp > pb ? "late" : ""}">${pb ? `${esc(usd(pp))} of ${esc(usd(pb))}` : esc(usd(pp))}</span></div>
<ul>${items.map(giftRow).join("")}</ul><button type="button" class="gfmore" data-p="${esc(p)}" data-gr="${esc(gr)}">+ Another gift for ${esc(p)}</button></section>`;
    }
  }
  $("gflist").innerHTML = h || `<p class="empty">${all.length ? "No gifts match this filter." : `No gifts for ${esc(o.name)}${yrs.length ? " " + yr : ""} yet. Add the first one above.`}</p>`;
  for (const a of $("gflist").querySelectorAll("a[data-gpath]")) giftSigned(a.dataset.gpath).then(u => { if (u.startsWith("https://")) a.href = u; });
}
// "Keep secret from …" on the add form. It turns itself on when the gift is for that person.
function renderSecretAdd(auto){
  const who = auto ? $("gfp").value.trim().toLowerCase() : "";
  const pick = people().filter(p => p.name.toLowerCase() === who).flatMap(p => p.emails);
  $("gfsecret").innerHTML = secretBoxes("", [...checkedEmails($("gfsecret")), ...pick], "Keep secret from");
}
$("gfp").addEventListener("input", () => renderSecretAdd(true));
async function giftSigned(path){
  const k = "g:" + path, c = urlCache[k]; if (c && c.exp > Date.now()) return c.u;
  const { data } = await sb.storage.from("gifts").createSignedUrl(path, 3600);
  const u = data?.signedUrl || ""; if (u) urlCache[k] = { u, exp: Date.now() + 50 * 60e3 };
  return u;
}
async function updGift(id, patch){
  const g = S.gifts.find(x => x.id === id); if (!g) return;
  Object.assign(g, patch); renderAll();
  await run(sb.from("gifts").update(patch).eq("id", id));
}
$("gfadd").addEventListener("submit", async e => {
  e.preventDefault();
  const person = $("gfp").value.trim(); if (!person) return;
  const hidden_from = checkedEmails($("gfsecret"));
  const famNext = S.occs.find(x => x.id === S.oc)?.kind === "family" ? ocEntries(S.occs.find(x => x.id === S.oc)).find(e => e.who.toLowerCase() === person.toLowerCase())?.next : null;
  const oc = S.occs.find(x => x.id === S.oc); if (!oc) return;
  const row = { holiday: oc.name, occasion_id: oc.id, year: ocYearly(oc) && oc.kind !== "family" ? (S.gyear ?? ocCycle(oc)) : null, person, gift: $("gfg").value.trim(), grp: $("gfgr").value, est: num($("gfe").value), hidden_from, ...(famNext ? { year: Number(famNext.slice(0, 4)) } : {}), sort: Date.now() / 1e6 };
  $("gfg").value = ""; $("gfe").value = ""; $("gfg").focus();
  const r = await run(sb.from("gifts").insert(row));
  if (r) toast(hidden_from.length ? `Added. ${namesFor(hidden_from)} won't see it.` : "Gift added");
  loadAll();
});
function openOc(id){ S.oc = id; S.gopen = null; S.gstat = null; S.ggrp = "All"; $("gfset").open = false; document.activeElement?.blur(); renderGifts(); renderAddresses(); scrollTo(0, 0); }
$("gftiles").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "ocnew") { $("ocf").hidden = false; $("ocn").value = ""; $("ocd").value = ""; $("ocsecret").innerHTML = ""; renderOcSecret(false); $("ocn").focus(); return; }
  openOc(b.dataset.oc);
});
$("gfback").addEventListener("click", () => openOc(null));
$("ock").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; S.ockind = b.dataset.k;
  for (const x of $("ock").children) x.setAttribute("aria-pressed", x.dataset.k === S.ockind);
  $("ocn").placeholder = { birthday:"e.g. Grandma's birthday", anniversary:"e.g. Our anniversary", family:"e.g. Family celebrations" }[S.ockind] || "e.g. Diwali 2027";
  $("ocd").hidden = S.ockind === "family"; });
$("ocn").addEventListener("input", () => renderOcSecret(true));
$("occancel").addEventListener("click", () => { $("ocf").hidden = true; });
$("ocf").addEventListener("submit", async e => {
  e.preventDefault(); const name = $("ocn").value.trim().slice(0, 60); if (!name) return;
  const hidden_from = checkedEmails($("ocsecret"));
  const r = await run(sb.from("occasions").insert({ name, kind: S.ockind, date: S.ockind === "family" ? null : $("ocd").value || null, yearly: S.ockind === "birthday" || S.ockind === "anniversary", hidden_from }).select());
  if (!r) return;
  $("ocf").hidden = true; S.occs.push(r[0]); openOc(r[0].id);
  if (hidden_from.length) toast(`Added. ${namesFor(hidden_from)} won't see it or its gifts.`);
  loadAll();
});
$("gfset").addEventListener("change", async e => {
  const o = S.occs.find(x => x.id === S.oc); if (!o) return;
  let patch;
  if (e.target.classList.contains("oc-sethide")) patch = { hidden_from: toggleHidden(o.hidden_from, e.target.value, e.target.checked) };
  else if (e.target.dataset.oc === "yearly") patch = e.target.checked ? { yearly: true } : { yearly: false, dates: [] };
  else if (e.target.dataset.oc === "moving") patch = e.target.checked ? { yearly: true, dates: o.date ? [{ date: o.date }] : [{ date: "" }] } : { dates: [], date: movingDates(o).find(d => days(d) >= 0) || o.date };
  else if (e.target.dataset.oc) { const f = e.target.dataset.oc; let v = e.target.value.trim(); if (f === "name" && !v) return; if (f === "date" && !v) v = null; patch = { [f]: v }; }
  if (!patch) return;
  Object.assign(o, patch); document.activeElement?.blur(); renderAll();
  await run(sb.from("occasions").update(patch).eq("id", o.id));
  if (patch.name) await run(sb.from("gifts").update({ holiday: patch.name }).eq("occasion_id", o.id));
});
// Family card dates: add, remove, and jump to adding a gift for that person.
async function saveDates(o, list){ o.dates = list; renderAll(); await run(sb.from("occasions").update({ dates: list }).eq("id", o.id)); }
$("gfdates").addEventListener("submit", async e => {
  e.preventDefault(); const o = S.occs.find(x => x.id === S.oc); if (!o) return;
  const who = $("fdw").value.trim(), d = $("fdd").value; if (!who || !d) return;
  document.activeElement?.blur();
  await saveDates(o, [...(o.dates || []), { who, md: d.slice(5), kind: $("fdk").value }]);
});
$("gfdates").addEventListener("click", async e => {
  const o = S.occs.find(x => x.id === S.oc); if (!o) return;
  const g = e.target.closest(".fd-gift");
  if (g) { $("gfp").value = g.dataset.p; renderSecretAdd(true); $("gfadd").scrollIntoView({ block:"center", behavior:"smooth" }); $("gfg").focus(); return; }
  const x = e.target.closest(".fd-x"); if (!x) return;
  if (!confirm(`Remove ${x.dataset.who}'s date?`)) return;
  await saveDates(o, (o.dates || []).filter(d => !(d.who === x.dataset.who && d.md === x.dataset.md)));
});
$("gfyears").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.gyear = Number(b.dataset.y); S.gopen = null; renderGifts(); } });
$("gfset").addEventListener("click", async e => {
  const o0 = S.occs.find(x => x.id === S.oc);
  if (o0 && e.target.closest(".mv-add")) { const v = $("mvd").value; if (!v) return; await saveDates(o0, [...(o0.dates || []).filter(d => d && d.date), { date: v }]); return; }
  if (o0 && e.target.closest(".mv-x")) { const d = e.target.closest(".mv-x").dataset.d; await saveDates(o0, (o0.dates || []).filter(x => x && x.date && x.date !== d)); return; }
  if (!e.target.closest(".oc-del")) return;
  const o = S.occs.find(x => x.id === S.oc); if (!o) return;
  const n = S.gifts.filter(g => g.occasion_id === o.id).length;
  if (!confirm(`Delete ${o.name}${n ? ` and its ${n} gift${n === 1 ? "" : "s"}` : ""}? This can't be undone.`)) return;
  const paths = S.gifts.filter(g => g.occasion_id === o.id).flatMap(g => (g.receipts || []).map(r => r.path)).filter(Boolean);
  await run(sb.from("occasions").delete().eq("id", o.id));
  if (paths.length) await sb.storage.from("gifts").remove(paths);
  openOc(null); loadAll();
});
$("gfstat").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.gstat = S.gstat === b.dataset.s ? null : b.dataset.s; renderGifts(); } });
$("gfgrp").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.ggrp = b.dataset.gr; renderGifts(); } });
$("gflist").addEventListener("click", async e => {
  const more = e.target.closest(".gfmore");
  if (more) { $("gfp").value = more.dataset.p; $("gfgr").value = more.dataset.gr; renderSecretAdd(true); $("gfadd").scrollIntoView({ block:"center", behavior:"smooth" }); $("gfg").focus(); return; }
  const li = e.target.closest(".gf"); if (!li) return; const id = li.dataset.id, g = S.gifts.find(x => x.id === id); if (!g) return;
  if (e.target.closest(".gfhd")) { S.gopen = S.gopen === id ? null : id; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".gf-cls")) { S.gopen = null; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".gf-del")) {
    if (!confirm(`Delete "${g.gift || "this gift"}"?`)) return;
    S.gopen = null; document.activeElement?.blur(); S.gifts = S.gifts.filter(x => x.id !== id); renderAll();
    await run(sb.from("gifts").delete().eq("id", id));
    toast("Deleted " + (g.gift || "gift"), () => run(sb.from("gifts").insert(g)).then(loadAll));
  } else if (e.target.closest(".gf-rx")) {
    const i = Number(e.target.closest(".gf-rx").dataset.i), r = (g.receipts || [])[i]; if (!r) return;
    if (!confirm(`Remove ${r.name || "this receipt"}?`)) return;
    document.activeElement?.blur();
    await updGift(id, { receipts: g.receipts.filter((_, k) => k !== i) });
    if (r.path) await sb.storage.from("gifts").remove([r.path]);
  }
});
$("gflist").addEventListener("change", async e => {
  const li = e.target.closest(".gf"); if (!li) return; const id = li.dataset.id, g = S.gifts.find(x => x.id === id); if (!g) return;
  if (e.target.classList.contains("gf-hide")) {
    await updGift(id, { hidden_from: toggleHidden(g.hidden_from, e.target.value, e.target.checked) });
  } else if (e.target.classList.contains("gf-f")) {
    const files = [...e.target.files]; if (!files.length) return;
    status("Uploading…"); const list = [];
    for (const f of files) {
      const ext = (f.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
      const path = id + "/" + crypto.randomUUID() + "." + ext;
      const { error } = await sb.storage.from("gifts").upload(path, f, { contentType: f.type || "application/octet-stream" });
      if (error) fail(error); else list.push({ name: f.name || "Receipt", path, at: new Date().toISOString() });
    }
    status(""); document.activeElement?.blur();
    if (list.length) await updGift(id, { receipts: [...(g.receipts || []), ...list] });
  } else if (e.target.dataset.g) {
    const f = e.target.dataset.g; let v = e.target.value;
    if ((f === "person") && !v.trim()) return;
    if (["est","budget","paid"].includes(f)) v = num(v);
    if (f === "eta" && !v) v = null;
    if (f === "link") v = fixUrl(v) || "";
    updGift(id, { [f]: v });
  }
});

// ---------- kids ----------
// The delivery plan is one docs row per line ("delivery:<key>"), so two phones can fill in different lines at once.
const PLAN = [
  ["eshaan","Who has Eshaan","Name and phone, and how fast they can get here"],
  ["backup","Backup if they can't come","Name and phone. Someone who can come at night"],
  ["routine","What they need to know about Eshaan","House key, car seat, preschool drop-off, meals, bedtime"],
  ["call","Who to call when labor starts","Doctor or labor and delivery line, and when to call"],
  ["hospital","Hospital and where to go","Address, which entrance, parking, after-hours door"],
  ["ride","How we get there","Who drives, and the plan if it's the middle of the night"],
  ["wishes","Wishes for the birth","Anything you want the nurses to know"],
  ["tell","Who to tell, and who does it","Family and friends, work"]
];
const planDoc = k => S.docs.find(d => d.id === "delivery:" + k);
const PHONE = /(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g;
const telHref = p => { const d = String(p || "").replace(/(?:ext|x)\.?\s*\d+$/i, "").replace(/[^\d+]/g, ""); return /^\d{10}$/.test(d) ? "+1" + d : d; };
// Escapes text and turns the phone numbers in it into call links.
function telText(text){
  let out = "", at = 0; const s = String(text || "");
  for (const m of s.matchAll(PHONE)) { out += esc(s.slice(at, m.index)) + `<a class="tel" href="tel:${esc(telHref(m[0]))}">${esc(m[0])}</a>`; at = m.index + m[0].length; }
  return out + esc(s.slice(at));
}
function showKid(k){
  S.kid = k; S.planEdit = null;
  for (const x of $("kseg").children) x.setAttribute("aria-pressed", x.dataset.k === k);
  $("kt").placeholder = k === "Baby" ? "Add a baby to-do, e.g. Wash newborn clothes Feb 20" : "Add a to-do for Eshaan, e.g. Tour preschool Jan 12";
  $("kt").setAttribute("aria-label", "New to-do for " + k);
  $("kt").value = "";
}
function renderKids(){
  const baby = S.kid === "Baby";
  const due = S.dates.find(d => /\bdue date\b/i.test(d.label)) || S.dates.find(d => /\bbaby\b/i.test(d.label));
  $("kdue").hidden = !baby || !due;
  if (due) { const n = days(due.date), w = Math.floor(n / 7), r = n % 7; $("kdue").innerHTML = n > 0 ? `<b>${w ? `${w} week${w === 1 ? "" : "s"}${r ? `, ${r} day${r === 1 ? "" : "s"}` : ""}` : `${n} day${n === 1 ? "" : "s"}`}</b> to ${esc(due.label)}, ${esc(fmt(due.date))}` : `<b>${esc(due.label)}</b> ${n === 0 ? "is today" : "was " + esc(fmt(due.date))}`; }
  $("kplan").hidden = !baby;
  // In the last four weeks (and just after) the plan opens itself and sits on Today too.
  const near = !!due && days(due.date) <= 28 && days(due.date) >= -14, filled = PLAN.filter(([k]) => planDoc(k)?.body.trim()).length;
  if (near && !S.planAuto) { S.planAuto = true; $("kplan").open = true; }
  $("toplan").hidden = !near; $("tpn").textContent = `Delivery plan · ${filled} of ${PLAN.length} filled in`;
  $("kpeopleh").textContent = PEOPLE[S.kid][0]; $("kpadd").textContent = baby ? "+ Add a doctor or hospital" : "+ Add a school or carer"; $("kpadd").hidden = S.contactsMissing;
  $("kpeoplel").innerHTML = peopleHtml(S.kid);
  if (baby) {
    $("kplann").textContent = `${PLAN.filter(([k]) => planDoc(k)?.body.trim()).length} of ${PLAN.length} filled in`;
    $("kplanl").innerHTML = PLAN.map(([k, label, hint]) => {
      const v = planDoc(k)?.body.trim() || "";
      if (S.planEdit === k) return `<form class="pl edit" data-k="${k}"><label>${esc(label)}<textarea rows="3" placeholder="${esc(hint)}">${esc(v)}</textarea></label><div class="acts"><button type="button" class="pl-x">Cancel</button><button class="pl-s">Save</button></div></form>`;
      return `<div class="pl" data-k="${k}"><button type="button" class="pl-go" aria-label="Edit: ${esc(label)}"><b>${esc(label)}</b><span class="pl-e">${v ? "Edit" : "Add"}</span></button><p class="${v ? "" : "mut"}">${v ? telText(v) : esc(hint)}</p></div>`;
    }).join("");
  }
  const [open, done] = areaTasks(S.kid);
  $("ktn").textContent = open.length;
  $("ktasks").innerHTML = open.length ? open.map(row).join("") : `<li class="empty">Nothing here.</li>`;
  $("kdonel").innerHTML = done.slice(0, 50).map(row).join(""); $("kdn").textContent = done.length; $("kdone").hidden = !done.length;
  fillFiles($("ktasks")); fillFiles($("kdonel"));
}
$("kseg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { showKid(b.dataset.k); S.open = null; document.activeElement?.blur(); renderAll(); } });
$("kplanl").addEventListener("click", e => {
  if (e.target.closest(".pl-x")) { S.planEdit = null; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".pl-go")) { S.planEdit = e.target.closest(".pl").dataset.k; document.activeElement?.blur(); renderKids(); $("kplanl").querySelector("textarea")?.focus(); }
});
$("kplanl").addEventListener("submit", async e => {
  e.preventDefault();
  const k = e.target.dataset.k, body = e.target.querySelector("textarea").value.trim();
  const rec = { id:"delivery:" + k, title: PLAN.find(x => x[0] === k)[1], body };
  const i = S.docs.findIndex(d => d.id === rec.id); if (i >= 0) S.docs[i] = rec; else S.docs.push(rec);
  S.planEdit = null; document.activeElement?.blur(); renderAll();
  await run(sb.from("docs").upsert(rec));
});
$("kadd").addEventListener("submit", async e => {
  e.preventDefault(); const typed = $("kt").value.trim(); if (!typed) return;
  $("kt").value = ""; addTo(S.kid, typed);
});
$("knl").addEventListener("submit", e => {
  e.preventDefault(); const n = $("knln").value.trim(); $("knln").value = "";
  if (n) startList(n, S.kid, $("klists"));
});
$("kpadd").addEventListener("click", () => { showView("contacts"); newContact(PEOPLE[S.kid][0]); });
$("toplan").addEventListener("click", () => { showKid("Baby"); showView("kids"); $("kplan").open = true; renderAll(); $("kplan").scrollIntoView({ block:"start" }); });

// ---------- health details (everyday layout) ----------
// Medicines and conditions for each person, and one line each for the pharmacy, insurance and who to call.
// Each is one docs row ("health:<key>"), so two phones can fill in different lines at once.
function healthLines(){
  const seen = new Set(), l = [];
  for (const m of S.members) {
    const n = String(m.name || "").trim(); if (!n || seen.has(n)) continue; seen.add(n);
    const e = String(m.email).toLowerCase();
    l.push(["meds:" + e, n + ": medicines", "Name, dose and when to take it, one per line"], ["info:" + e, n + ": allergies and conditions", "Anything a doctor would ask about"]);
  }
  return [...l, ["pharmacy", "Pharmacy", "Name, phone and address"], ["insurance", "Insurance", "Plan name and the number to call"], ["emergency", "Who to call in an emergency", "Name and phone"]];
}
const healthDoc = k => S.docs.find(d => d.id === "health:" + k);
function renderHealth(){
  const l = healthLines();
  $("hlinfon").textContent = `${l.filter(([k]) => healthDoc(k)?.body.trim()).length} of ${l.length} filled in`;
  $("hlinfol").innerHTML = l.map(([k, label, hint]) => {
    const v = healthDoc(k)?.body.trim() || "";
    if (S.healthEdit === k) return `<form class="pl edit" data-k="${esc(k)}"><label>${esc(label)}<textarea rows="4" placeholder="${esc(hint)}">${esc(v)}</textarea></label><div class="acts"><button type="button" class="pl-x">Cancel</button><button class="pl-s">Save</button></div></form>`;
    return `<div class="pl" data-k="${esc(k)}"><button type="button" class="pl-go" aria-label="Edit: ${esc(label)}"><b>${esc(label)}</b><span class="pl-e">${v ? "Edit" : "Add"}</span></button><p class="${v ? "" : "mut"}">${v ? telText(v) : esc(hint)}</p></div>`;
  }).join("");
}
$("hlinfol").addEventListener("click", e => {
  if (e.target.closest(".pl-x")) { S.healthEdit = null; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".pl-go")) { S.healthEdit = e.target.closest(".pl").dataset.k; document.activeElement?.blur(); renderHealth(); $("hlinfol").querySelector("textarea")?.focus(); }
});
$("hlinfol").addEventListener("submit", async e => {
  e.preventDefault();
  const k = e.target.dataset.k, body = e.target.querySelector("textarea").value.trim();
  const rec = { id:"health:" + k, title: healthLines().find(x => x[0] === k)?.[1] || "Health", body };
  const i = S.docs.findIndex(d => d.id === rec.id); if (i >= 0) S.docs[i] = rec; else S.docs.push(rec);
  S.healthEdit = null; document.activeElement?.blur(); renderAll();
  await run(sb.from("docs").upsert(rec));
});

// ---------- first-time questions (everyday layout) ----------
// Each person gets these the first time they open the app. Answers save as they go, into the same places the app keeps
// everything else. How far each person got is a docs row ("setup:<email>"), and "setup:home" says the shared ones are done.
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const OB = { open:false, i:0, steps:[], added:new Set(), later:false, busy:false };
const setupDoc = k => S.docs.find(d => d.id === "setup:" + k)?.body || "";
const meRow = () => S.members.find(m => String(m.email).toLowerCase() === S.me);
async function saveDoc(id, title, body){
  const rec = { id, title, body };
  if ((S.docs.find(d => d.id === id)?.body || "") === body) return true;
  if (!await run(sb.from("docs").upsert(rec))) return false;
  const i = S.docs.findIndex(d => d.id === id); if (i >= 0) S.docs[i] = rec; else S.docs.push(rec);
  return true;
}
// Saves the lines on a step. "keys" are health lines (see healthLines).
const healthStep = keys => ({
  fields: () => keys().map(k => { const [, label, hint] = healthLines().find(x => x[0] === k) || [k, k, ""]; return { id:k, label: label.replace(/^.*: /, "").replace(/^./, c => c.toUpperCase()), type:"area", ph:hint, value: healthDoc(k)?.body || "" }; }),
  save: async v => { for (const k of keys()) if (!await saveDoc("health:" + k, healthLines().find(x => x[0] === k)?.[1] || "Health", v[k])) return "That didn't save. Check your connection and try again."; }
});
async function saveName(v){
  const name = v.name.slice(0, 20), me = meRow(), was = String(me?.name || "").trim();
  if (!name) return "Type the name you'd like the app to show.";
  if (/^(both|all|everyone|shared)$/i.test(name)) return "Please pick a different name. The app already uses that word.";
  if (S.members.some(m => m !== me && String(m.name || "").trim().toLowerCase() === name.toLowerCase())) return "Someone else here already uses that name.";
  if (name === was) return;
  const r = await run(sb.from("members").update({ name }).eq("email", me.email).select());
  if (!r || !r.length) return "Your name didn't save. Check your connection and try again.";
  me.name = name;
  // To-dos remember who they're for by name, so carry them over.
  if (was) { await run(sb.from("tasks").update({ owner: name }).eq("owner", was)); for (const t of S.tasks) if (t.owner === was) t.owner = name; }
}
// Steps where you can add several things. add() returns the new row's key, or a message starting with "!".
const contactStep = grp => ({
  list: () => S.contacts.filter(c => c.grp === grp).map(c => ({ key:"contacts:" + c.id, t:c.name, d:[c.role, c.phone].filter(Boolean).join(" · ") })),
  add: async v => { const r = await run(sb.from("contacts").insert({ name:v.what, role:v.role, phone:v.phone, grp }).select().single()); if (!r) return; if (!S.contacts.some(c => c.id === r.id)) S.contacts.push(r); return "contacts:" + r.id; }
});
const famCard = () => S.occs.find(o => o.kind === "family");
const OBSTEPS = [
  { id:"name", h:"Welcome to Home base", p:"This is a private place for the two of you to keep to-dos, health details, trips and family dates. A few questions will set it up. Only your name is needed. Skip the rest if you like, and change anything later.",
    fields: () => [{ id:"name", label:"What should the app call you?", ph:"First name or nickname", value: meRow()?.name || "" }], save: saveName },
  { id:"health", h:"Your health", p:"Handy at a doctor's visit. You'll both be able to see this.", ...healthStep(() => ["meds:" + S.me, "info:" + S.me]) },
  { id:"shared", home:true, h:"For both of you", p:"Phone numbers you type become tap to call.", ...healthStep(() => ["pharmacy", "insurance", "emergency"]) },
  { id:"doctors", home:true, h:"Your doctors", p:"Add the doctors and dentists you see, one at a time.", ...contactStep("Doctors and health"),
    fields: () => [{ id:"what", label:"Name", ph:"e.g. Dr. Lee" }, { id:"role", label:"What they do", ph:"e.g. Eye doctor" }, { id:"phone", label:"Phone", type:"tel" }] },
  { id:"bills", home:true, h:"Bills and renewals", p:"What needs paying or renewing? The app shows each one when it's due, and adds the next one when you tick it off.",
    tips: ["Property tax","Home insurance","Car registration","Car insurance","Passport renewal","Credit card bill"],
    fields: () => [{ id:"what", label:"What is it?", ph:"e.g. Property tax" }, { id:"due", label:"Next due", type:"date", need:"Add the date it's next due." }, { id:"recur", label:"How often", type:"select", opts:[["yearly","Every year"],["semiannual","Every 6 months"],["quarterly","Every 3 months"],["monthly","Every month"],["","Just once"]] }],
    list: () => S.tasks.filter(t => t.area === "Money & admin" && !t.done && !t.checklist).map(t => ({ key:"tasks:" + t.id, t:t.title, d:[t.due && fmt(t.due), t.recur && RECUR[t.recur]].filter(Boolean).join(" · ") })),
    add: async v => { const r = await run(sb.from("tasks").insert({ title:v.what, area:"Money & admin", owner:"Both", due:v.due, recur:v.recur }).select().single()); if (!r) return; if (!S.tasks.some(t => t.id === r.id)) S.tasks.push(r); return "tasks:" + r.id; } },
  { id:"helpers", home:true, h:"People who help at home", p:"Plumber, electrician, cleaner, gardener, or a neighbor with a spare key.", ...contactStep("Home help and repairs"),
    fields: () => [{ id:"what", label:"Name", ph:"Person or company" }, { id:"role", label:"What they do", ph:"e.g. Plumber" }, { id:"phone", label:"Phone", type:"tel" }] },
  { id:"dates", home:true, h:"Birthdays and anniversaries", p:"Whose dates do you like to remember? They show on the calendar and under Holidays every year.",
    fields: () => [{ id:"what", label:"Whose is it?", ph:"e.g. Grandma" }, { id:"month", label:"Month", type:"select", opts: MONTHS.map((m, i) => [pad(i + 1), m]) }, { id:"day", label:"Day", type:"number", need:"Add the day of the month." }, { id:"kind", label:"Which", type:"select", opts:[["birthday","Birthday"],["anniversary","Anniversary"]] }],
    list: () => { const o = famCard(); return o ? ocEntries(o).map(e => ({ key:"date:" + e.md + e.kind + e.who, t:(e.kind === "anniversary" ? "💍 " : "🎂 ") + e.who, d:MONTHS[Number(e.md.slice(0, 2)) - 1] + " " + Number(e.md.slice(3)) })) : []; },
    add: async v => {
      const d = Number(v.day), m = Number(v.month); if (!Number.isInteger(d) || d < 1 || d > new Date(2024, m, 0).getDate()) return "!That day isn't in " + MONTHS[m - 1] + ".";
      const e = { who:v.what, md:v.month + "-" + pad(d), kind:v.kind }; let o = famCard();
      if (o) { const dates = [...(o.dates || []), e]; if (!await run(sb.from("occasions").update({ dates }).eq("id", o.id))) return; o.dates = dates; }
      else { o = await run(sb.from("occasions").insert({ name:"Family dates", kind:"family", dates:[e], hidden_from:[] }).select().single()); if (!o) return; if (!S.occs.some(x => x.id === o.id)) S.occs.push(o); }
      return "date:" + e.md + e.kind + e.who; } },
  { id:"trips", home:true, h:"Looking forward to", p:"A trip, a visit or a celebration. The app counts down the days at the top of Today.",
    fields: () => [{ id:"what", label:"What is it?", ph:"e.g. Trip to see family" }, { id:"due", label:"When", type:"date", need:"Add the date." }],
    list: () => [...S.dates].sort((a, b) => a.date.localeCompare(b.date)).map(d => ({ key:"dates:" + d.id, t:d.label, d:fmt(d.date) })),
    add: async v => { const r = await run(sb.from("dates").insert({ label:v.what, date:v.due }).select().single()); if (!r) return; if (!S.dates.some(d => d.id === r.id)) S.dates.push(r); return "dates:" + r.id; } },
  { id:"end", h:"You're all set", p:"", tour:["Type anything in the box on Today, like “Call dentist Friday”, and tap Add. The app works out the date.","Tap Calendar on Today to see the month.","Health has your medicines, doctors and appointments. Travel has trips and packing lists.","Tap 📞 at the top for everyone's phone numbers, and 🔍 to find anything.","To answer these questions again, tap Setup questions at the bottom of Today."] }
];
// Opens the questions by themselves until this person has been through them once.
function offerSetup(){
  if (!EVERYDAY || OB.open || OB.later || S.giftsMissing || S.contactsMissing || !meRow() || setupDoc(S.me) === "done") return;
  openSetup(false);
}
function openSetup(again){
  if (!meRow()) return;
  // Whoever goes second is only asked about themselves.
  OB.steps = OBSTEPS.filter(s => again || !s.home || setupDoc("home") !== "done");
  OB.i = again ? 0 : Math.max(0, OB.steps.findIndex(s => s.id === setupDoc(S.me)));
  OB.open = true; OB.added.clear(); $("ob").hidden = false; document.body.classList.add("sopen"); renderSetup();
}
function closeSetup(){ OB.open = false; $("ob").hidden = true; document.body.classList.remove("sopen"); showView("board"); renderAll(); }
function renderSetup(){
  const s = OB.steps[OB.i], last = s.id === "end";
  $("obn").textContent = `${OB.i + 1} of ${OB.steps.length}`; $("obh").textContent = last && meRow()?.name ? `You're all set, ${meRow().name}` : s.h; $("obp").textContent = s.p; $("obp").hidden = !s.p; $("obmsg").textContent = "";
  $("oblater").hidden = last; $("obback").hidden = OB.i === 0; $("obnext").textContent = last ? "Open Home base" : "Next";
  const fs = s.fields ? s.fields() : [];
  $("obf").innerHTML = (s.tips ? `<div class="chips obtips">${s.tips.map(t => `<button type="button">${esc(t)}</button>`).join("")}</div>` : "") + fs.map(f => {
    const at = `data-id="${esc(f.id)}" placeholder="${esc(f.ph || "")}"`;
    return `<label>${esc(f.label)}${f.type === "area" ? `<textarea rows="4" ${at}>${esc(f.value)}</textarea>` : f.type === "select" ? `<select data-id="${esc(f.id)}">${f.opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select>` : `<input type="${f.type || "text"}"${f.type === "number" ? ' inputmode="numeric" min="1" max="31"' : ""} ${at} value="${esc(f.value || "")}">`}</label>`;
  }).join("") + (s.add ? `<button class="sec">+ Add to the list</button>` : "");
  $("obf").hidden = !fs.length;
  renderSetupList(); $("ob").scrollTop = 0; $("obh").focus({ preventScroll:true });
}
function renderSetupList(){
  const s = OB.steps[OB.i];
  $("obl").className = s.tour ? "obtour" : "";
  $("obl").innerHTML = s.tour ? s.tour.map(t => `<li>${esc(t)}</li>`).join("") : s.list ? s.list().map(x => `<li class="cali" style="--c:var(--occ)"><div><b>${esc(x.t)}</b>${x.d ? `<span>${esc(x.d)}</span>` : ""}</div>${OB.added.has(x.key) ? `<button type="button" class="att-x" data-key="${esc(x.key)}" aria-label="Remove ${esc(x.t)}">×</button>` : ""}</li>`).join("") : "";
}
const setupValues = () => Object.fromEntries([...$("obf").querySelectorAll("[data-id]")].map(x => [x.dataset.id, x.value.trim()]));
// Adds what's typed on a list step. Returns false if something needs fixing first.
async function addSetup(){
  const s = OB.steps[OB.i], v = setupValues(), say = m => { $("obmsg").textContent = m; return false; };
  if (!v.what) return say("Type a name first.");
  const miss = s.fields().find(f => f.need && !v[f.id]); if (miss) return say(miss.need);
  const key = await s.add(v);
  if (!key) return say("That didn't save. Check your connection and try again.");
  if (key[0] === "!") return say(key.slice(1));
  OB.added.add(key); $("obmsg").textContent = "";
  for (const x of $("obf").querySelectorAll("input")) x.value = "";
  renderSetupList(); return true;
}
async function busySetup(fn){ if (OB.busy) return; OB.busy = true; $("obnext").disabled = true; try { await fn(); } finally { OB.busy = false; $("obnext").disabled = false; } }
async function nextSetup(){
  const s = OB.steps[OB.i];
  if (s.id === "end") { closeSetup(); return; }
  if (s.add) { if (setupValues().what && !await addSetup()) return; }
  else { const bad = await s.save(setupValues()); if (bad) { $("obmsg").textContent = bad; return; } }
  const to = OB.steps[OB.i + 1], done = setupDoc(S.me) === "done";
  // The shared questions count as done once someone has reached the end of them.
  if (to.id === "end" && OB.steps.some(x => x.home) && !await saveDoc("setup:home", "Setup", "done")) return;
  if (!done && !await saveDoc("setup:" + S.me, "Setup", to.id === "end" ? "done" : to.id)) { $("obmsg").textContent = "That didn't save. Check your connection and try again."; return; }
  OB.i++; renderSetup();
}
$("obnext").addEventListener("click", () => busySetup(nextSetup));
$("obback").addEventListener("click", () => { if (!OB.busy) { OB.i--; renderSetup(); } });
$("oblater").addEventListener("click", () => { OB.later = true; closeSetup(); toast("The questions will be here next time you open the app."); });
$("obgo").addEventListener("click", () => openSetup(true));
$("obf").addEventListener("submit", e => { e.preventDefault(); busySetup(OB.steps[OB.i].add ? addSetup : nextSetup); });
$("obf").addEventListener("click", e => { const b = e.target.closest(".obtips button"); if (!b) return; $("obf").querySelector("[data-id=what]").value = b.textContent; $("obf").querySelector("[data-id=due]")?.focus(); });
$("obl").addEventListener("click", e => {
  const b = e.target.closest(".att-x"); if (!b) return;
  busySetup(async () => {
    const key = b.dataset.key, at = key.indexOf(":"), tbl = key.slice(0, at), id = key.slice(at + 1);
    if (tbl === "date") {
      const o = famCard(); if (!o) return; const i = o.dates.findIndex(x => x.md + x.kind + x.who === id); if (i < 0) return;
      const dates = o.dates.filter((_, k) => k !== i); if (await run(sb.from("occasions").update({ dates }).eq("id", o.id))) o.dates = dates; else return;
    } else {
      if (!await run(sb.from(tbl).delete().eq("id", id))) return;
      S[tbl] = S[tbl].filter(x => x.id !== id);
    }
    OB.added.delete(key); renderSetupList();
  });
});

// ---------- contacts ----------
const CGROUPS = EVERYDAY ? ["Doctors and health","Home help and repairs","Money and insurance","Travel","Family and friends","Other"]
  : ["House purchase","Lenders","Inspectors","Contractors","Movers and home help","Preschools and care","Doctors and hospital","Family and friends","Other"];
const FRIENDS = "Family and friends";
const CTSETUP = `<p class="empty">Contacts needs a one-time setup in Supabase before it can save anything. Run the Contacts and purchases part of schema.sql in the SQL Editor, then reopen the app.</p>`;
const webUrl = v => { const u = fixUrl(v); return u.startsWith("http") ? u : ""; };
const mapUrl = a => "https://maps.google.com/?q=" + encodeURIComponent(a);
// Contractors on the Bids screen show here too, read from the bid so there's only one place to update them.
function bidContacts(){
  const mine = new Set(S.contacts.map(c => c.name.trim().toLowerCase()));
  return S.bids.filter(b => b.in_contacts !== false && !mine.has(b.contractor.trim().toLowerCase())).map(b => {
    const c = String(b.contact || "");
    return { id:"bid:" + b.id, bid:b.id, name:b.contractor, grp:"Contractors", role:b.status, phone:(c.match(PHONE) || [""])[0], email:(c.match(/[^\s,;()<>]+@[^\s,;()<>]+\.[a-z]{2,}/i) || [""])[0], website:"", address:"", notes:"" };
  });
}
function contactCard(c, ws, editable = true){
  const open = editable && S.openContact === c.id, tel = telHref(c.phone), web = webUrl(c.website);
  const f = (k, label, type = "text", ph = "") => `<label>${label}<input data-ct="${k}" type="${type}" value="${esc(c[k] || "")}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  return `<article class="ct" data-id="${esc(c.id)}">
<div class="cth">${`<button type="button" class="ctn"${editable && !c.bid ? ` aria-expanded="${open}"` : ""}><b>${mark(c.name || "New contact", ws)}</b>${c.role ? `<span>${mark(c.role, ws)}</span>` : ""}</button>`}
${tel ? `<a class="ctb call" href="tel:${esc(tel)}" aria-label="Call ${esc(c.name)}">Call</a><a class="ctb" href="sms:${esc(tel)}" aria-label="Text ${esc(c.name)}">Text</a>` : ""}${c.email ? `<a class="ctb" href="mailto:${esc(c.email)}" aria-label="Email ${esc(c.name)}">Email</a>` : ""}</div>
${!open ? `${c.phone || c.address || web ? `<p class="ctd">${[c.phone && esc(c.phone), c.address && `<a href="${esc(mapUrl(c.address))}" target="_blank" rel="noopener">${esc(c.address)}</a>`, web && `<a href="${esc(web)}" target="_blank" rel="noopener">Website</a>`].filter(Boolean).join(" · ")}</p>` : ""}${c.notes ? `<p class="nt">${mark(c.notes, ws)}</p>` : ""}${c.bid ? `<p class="ctd">From Bids. Tap the name to open it there.</p>` : ""}`
: `<div class="edit"><div class="g">${f("name", "Name")}${c.grp === FRIENDS ? f("role", "Who they are", "text", "e.g. College friends") : f("role", "What they do", "text", EVERYDAY ? "e.g. Eye doctor" : "e.g. Escrow officer")}</div>
<label>Group<select data-ct="grp">${opts(CGROUPS, c.grp)}</select></label>
<div class="g">${f("phone", "Phone", "tel")}${f("email", "Email", "email")}</div>
<div class="g">${f("address", "Address")}${f("website", "Website")}</div>
<label>Notes<textarea data-ct="notes" rows="3">${esc(c.notes || "")}</textarea></label>
<div class="acts"><button type="button" class="ct-del">Delete</button><button type="button" class="ct-cls">Done</button></div></div>`}
</article>`;
}
function renderContacts(){
  $("ctadd").hidden = S.contactsMissing;
  const all = [...S.contacts, ...bidContacts()], ws = words(S.ctq);
  const used = CGROUPS.filter(g => all.some(c => (c.grp || "Other") === g));
  if (S.ctgrp !== "All" && !used.includes(S.ctgrp)) S.ctgrp = "All";
  $("ctgrps").innerHTML = used.length > 1 ? ["All", ...used].map(g => `<button type="button" data-g="${esc(g)}" aria-pressed="${g === S.ctgrp}">${esc(g)}</button>`).join("") : "";
  const vis = all.filter(c => c.id === S.openContact || ((S.ctgrp === "All" || (c.grp || "Other") === S.ctgrp) && has([c.name, c.role, c.grp, c.phone, c.email, c.address, c.notes], ws)));
  const groups = [...CGROUPS, ...new Set(vis.map(c => c.grp || "Other").filter(g => !CGROUPS.includes(g)))];
  $("contacts").innerHTML = (S.contactsMissing ? CTSETUP : "") + (vis.length ? groups.map(g => {
    const l = vis.filter(c => (c.grp || "Other") === g).sort((a, b) => a.name.localeCompare(b.name));
    return l.length ? `<section class="ctg"><h3>${esc(g)}</h3>${l.map(c => contactCard(c, ws)).join("")}</section>` : "";
  }).join("") : S.contactsMissing ? "" : `<p class="empty">${ws.length ? `Nobody matches "${esc(S.ctq.trim())}".` : "No contacts yet. Add the people you call most."}</p>`);
}
async function newContact(grp){
  if (S.contactsMissing) return;
  const made = await run(sb.from("contacts").insert({ name:"", grp: grp || (S.ctgrp === "All" ? "Other" : S.ctgrp) }).select().single());
  if (!made) return;
  if (!S.contacts.some(c => c.id === made.id)) S.contacts.push(made);
  S.ctq = ""; $("ctq").value = ""; S.ctgrp = "All"; S.openContact = made.id; document.activeElement?.blur(); renderAll();
  const el = $("contacts").querySelector(`.ct[data-id="${CSS.escape(made.id)}"]`); el?.scrollIntoView({ block:"center" }); el?.querySelector("[data-ct=name]")?.focus();
}
// Closing a contact that was never filled in throws it away, so a stray tap doesn't leave a blank card.
async function closeContact(){
  const c = S.contacts.find(x => x.id === S.openContact); S.openContact = null; document.activeElement?.blur();
  const blank = c && !["name","role","phone","email","address","website","notes"].some(k => String(c[k] || "").trim());
  if (blank) S.contacts = S.contacts.filter(x => x.id !== c.id);
  renderAll();
  if (blank) await run(sb.from("contacts").delete().eq("id", c.id));
}
$("copen").addEventListener("click", () => showView("contacts"));
$("ctadd").addEventListener("click", () => newContact());
$("ctq").addEventListener("input", () => { S.ctq = $("ctq").value; renderContacts(); });
$("ctgrps").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.ctgrp = b.dataset.g; renderContacts(); } });
// Friends and family addresses, on the Holidays page. These are the Contacts in the Family and friends group,
// so an address is only ever kept in one place. Tapping a name opens the same edit card as Contacts.
function renderAddresses(){
  $("gfaddr").hidden = !!S.oc;
  $("adnew").hidden = S.contactsMissing;
  const l = S.contacts.filter(c => c.grp === FRIENDS).sort((a, b) => a.name.localeCompare(b.name));
  $("adn").textContent = l.length || "";
  $("adl").innerHTML = S.contactsMissing ? CTSETUP : l.length ? l.map(c => {
    if (S.openContact === c.id) return contactCard(c, []);
    const a = addressLines(c.address);
    return `<article class="ct ad" data-id="${esc(c.id)}"><div class="cth"><button type="button" class="ctn" aria-expanded="false"><b>${esc(c.name || "New contact")}</b>${c.role ? `<span>${esc(c.role)}</span>` : ""}</button>${a.length ? `<button type="button" class="ctb ad-copy" aria-label="Copy the address for ${esc(c.name)}">Copy</button>` : ""}</div>
<p class="ctd">${a.length ? `<a href="${esc(mapUrl(a.join(", ")))}" target="_blank" rel="noopener">${a.map(esc).join("<br>")}</a>` : "No address yet. Tap the name to add one."}</p></article>`;
  }).join("") : `<p class="empty">No addresses yet. Add the people you send cards and gifts to.</p>`;
}
$("adf").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("adname").value.trim(), address = addressLines($("adtext").value).join(", "); if (!name) return;
  const made = await run(sb.from("contacts").insert({ name, address, grp: FRIENDS }).select().single());
  if (!made) return;
  if (!S.contacts.some(c => c.id === made.id)) S.contacts.push(made);
  $("adname").value = ""; $("adtext").value = ""; $("adnew").open = false; document.activeElement?.blur(); renderAll();
  toast("Added " + name);
});
$("adl").addEventListener("click", async e => {
  if (!e.target.closest(".ad-copy")) return;
  const c = S.contacts.find(x => x.id === e.target.closest(".ct").dataset.id); if (!c) return;
  try { await navigator.clipboard.writeText([c.name, ...addressLines(c.address)].join("\n")); toast("Copied " + c.name); }
  catch { toast("Couldn't copy. Press and hold the address instead."); }
});
// The Contacts page and the address list on Holidays share these.
for (const box of ["contacts", "adl"]) $(box).addEventListener("click", async e => {
  const card = e.target.closest(".ct"); if (!card) return; const id = card.dataset.id;
  if (e.target.closest(".ctn")) {
    if (id.startsWith("bid:")) { goTo("bid", id.slice(4)); return; }
    const was = S.openContact; if (was) await closeContact();
    if (was !== id) { S.openContact = id; document.activeElement?.blur(); renderAll(); }
  } else if (e.target.closest(".ct-cls")) closeContact();
  else if (e.target.closest(".ct-del")) {
    const c = S.contacts.find(x => x.id === id); if (!c) return;
    S.openContact = null; document.activeElement?.blur(); S.contacts = S.contacts.filter(x => x.id !== id); renderAll();
    await run(sb.from("contacts").delete().eq("id", id));
    toast("Deleted " + (c.name || "contact"), () => run(sb.from("contacts").insert(c)).then(loadAll));
  }
});
for (const box of ["contacts", "adl"]) $(box).addEventListener("change", async e => {
  const card = e.target.closest(".ct"), k = e.target.dataset.ct; if (!card || !k) return;
  const c = S.contacts.find(x => x.id === card.dataset.id); if (!c) return;
  c[k] = e.target.value.trim();
  await run(sb.from("contacts").update({ [k]: c[k] }).eq("id", c.id));
});
$("kpeoplel").addEventListener("click", openPerson);

// ---------- renovation purchases ----------
const BGROUPS = ["Lighting and electrical","Plumbing fixtures","Tile","Flooring","Windows and doors","Siding","Appliances","Other"];
const BYSTAT = [["choosing","Choosing"],["picked","Picked"],["ordered","Ordered"],["delivered","Delivered"]];
const byLabel = k => (BYSTAT.find(x => x[0] === k) || BYSTAT[0])[1];
const byColor = k => ({ choosing:"#9aa6a0", picked:"#c9a227", ordered:"#2f6fb0", delivered:"#1e8a6e" }[k] || "#9aa6a0");
const byTotal = b => (num(b.price) || 0) * (b.qty ?? 1);
$("byg").innerHTML = opts(BGROUPS, "Lighting and electrical");
function buyCard(b){
  const open = S.openBuy === b.id, t = byTotal(b), late = b.delivery && b.status !== "delivered" && days(b.delivery) < 0, url = webUrl(b.link);
  const f = (k, label, type = "text", extra = "") => `<label>${label}<input data-by="${k}" type="${type}" value="${esc(b[k] ?? "")}" ${extra}></label>`;
  const when = b.delivery ? (b.status === "delivered" ? "Delivered " : late ? "Was due " : "Arrives ") + fmt(b.delivery) : "";
  return `<li class="gf by" data-id="${esc(b.id)}" style="--c:${byColor(b.status)}">
<button type="button" class="gfhd" aria-expanded="${open}"><span class="sdot"></span><span><b>${esc(b.item)}</b><span class="meta">${[byLabel(b.status), b.room, b.shop].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join("")}${when ? `<span class="${late ? "late" : ""}">${esc(when)}</span>` : ""}</span></span><span class="gfp">${t ? esc(usd(t)) : "—"}${(b.qty ?? 1) > 1 && t ? `<small>${esc(b.qty)} × ${esc(money2(b.price))}</small>` : ""}</span></button>
${!open && url ? `<a class="gflink" href="${esc(url)}" target="_blank" rel="noopener">Open link</a>` : ""}
${open ? `<div class="edit">${f("item", "Item")}
<div class="g"><label>Status<select data-by="status">${BYSTAT.map(([k, l]) => `<option value="${k}"${k === b.status ? " selected" : ""}>${l}</option>`).join("")}</select></label><label>Type<select data-by="grp">${opts(BGROUPS, b.grp)}</select></label></div>
<div class="g">${f("price", "Price each $", "number", 'inputmode="decimal" min="0" step="0.01"')}${f("qty", "How many", "number", 'inputmode="decimal" min="0" step="any"')}</div>
<div class="g">${f("delivery", "Delivery date", "date")}${f("room", "Room", "text", 'placeholder="e.g. Basement bath"')}</div>
<div class="g">${f("shop", "Store")}${f("order_no", "Order number")}</div>
${f("link", "Link", "url", 'inputmode="url" placeholder="Paste the product page"')}${url ? `<a class="gflink" href="${esc(url)}" target="_blank" rel="noopener">Open link</a>` : ""}
<label>Notes<textarea data-by="notes" rows="3" placeholder="Model, finish, size, lead time">${esc(b.notes || "")}</textarea></label>
<div class="acts"><button type="button" class="by-del del">Delete</button><button type="button" class="by-cls">Done</button></div></div>` : ""}</li>`;
}
const money2 = n => "$" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
function renderBuys(){
  $("byadd").hidden = S.buysMissing;
  if (S.buysMissing) { $("bysum").innerHTML = ""; $("bystat").innerHTML = ""; $("buys").innerHTML = `<p class="empty">Purchases needs a one-time setup in Supabase before it can save anything. Run the Contacts and purchases part of schema.sql in the SQL Editor, then reopen the app.</p>`; return; }
  const sum = l => l.reduce((s, b) => s + byTotal(b), 0), bought = S.buys.filter(b => b.status === "ordered" || b.status === "delivered");
  const next = S.buys.filter(b => b.delivery && b.status !== "delivered").sort((a, b) => a.delivery.localeCompare(b.delivery))[0];
  $("bysum").innerHTML = S.buys.length ? `<div><b>${esc(usd(sum(S.buys)))}</b><span>everything listed</span></div><div><b>${esc(usd(sum(bought)))}</b><span>ordered so far</span></div>${next ? `<div><b>${esc(fmt(next.delivery))}</b><span>next delivery: ${esc(next.item)}</span></div>` : ""}` : "";
  const n = k => S.buys.filter(b => b.status === k).length;
  if (S.bystat !== "All" && !n(S.bystat)) S.bystat = "All";
  $("bystat").innerHTML = S.buys.length ? [["All","All"], ...BYSTAT.filter(([k]) => n(k))].map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${k === S.bystat}">${l}${k === "All" ? "" : " " + n(k)}</button>`).join("") : "";
  const vis = S.buys.filter(b => S.bystat === "All" || b.status === S.bystat || b.id === S.openBuy);
  $("buys").innerHTML = vis.length ? [...BGROUPS, ...new Set(vis.map(b => b.grp).filter(g => !BGROUPS.includes(g)))].map(g => {
    const l = vis.filter(b => b.grp === g).sort((a, b) => a.item.localeCompare(b.item)); if (!l.length) return "";
    return `<section class="gfperson"><div class="gfph"><b>${esc(g)}</b><span>${sum(l) ? esc(usd(sum(l))) : ""}</span></div><ul>${l.map(buyCard).join("")}</ul></section>`;
  }).join("") : `<p class="empty">Nothing here yet. Add the first thing you're buying.</p>`;
}
$("byadd").addEventListener("submit", async e => {
  e.preventDefault(); const item = $("byi").value.trim(); if (!item) return;
  const rec = { item, grp: $("byg").value, price: num($("byp").value) };
  $("byi").value = ""; $("byp").value = ""; $("byi").focus();
  await run(sb.from("purchases").insert(rec)); loadAll();
});
$("bystat").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.bystat = b.dataset.s; renderBuys(); } });
$("buys").addEventListener("click", async e => {
  const li = e.target.closest(".by"); if (!li) return; const id = li.dataset.id;
  if (e.target.closest(".gfhd")) { S.openBuy = S.openBuy === id ? null : id; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".by-cls")) { S.openBuy = null; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".by-del")) {
    const b = S.buys.find(x => x.id === id); if (!b) return;
    S.openBuy = null; document.activeElement?.blur(); S.buys = S.buys.filter(x => x.id !== id); renderAll();
    await run(sb.from("purchases").delete().eq("id", id));
    toast("Deleted " + b.item, () => run(sb.from("purchases").insert(b)).then(loadAll));
  }
});
$("buys").addEventListener("change", async e => {
  const li = e.target.closest(".by"), k = e.target.dataset.by; if (!li || !k) return;
  const b = S.buys.find(x => x.id === li.dataset.id); if (!b) return;
  let v = e.target.value.trim();
  if (k === "item" && !v) { e.target.value = b.item; return; }
  if (k === "price") v = num(v); else if (k === "qty") v = num(v) ?? 1; else if (k === "delivery") v = v || null;
  b[k] = v; if (e.target.tagName === "SELECT") { document.activeElement?.blur(); renderAll(); }
  await run(sb.from("purchases").update({ [k]: v }).eq("id", b.id));
});

// ---------- fill-in lines ----------
// A block of labelled lines, each one docs row ("<prefix><key>"), so two phones can fill in different lines at once.
// Used for the care sheet and the house file's key facts.
function lineBlock(box, prefix, lines){
  const B = { edit:null };
  B.val = k => S.docs.find(d => d.id === prefix + k)?.body.trim() || "";
  B.filled = () => lines.filter(([k]) => B.val(k)).length;
  B.render = () => { $(box).innerHTML = lines.map(([k, label, hint]) => {
    const v = B.val(k);
    if (B.edit === k) return `<form class="pl edit" data-k="${esc(k)}"><label>${esc(label)}<textarea rows="4" placeholder="${esc(hint)}">${esc(v)}</textarea></label><div class="acts"><button type="button" class="pl-x">Cancel</button><button class="pl-s">Save</button></div></form>`;
    return `<div class="pl" data-k="${esc(k)}"><button type="button" class="pl-go" aria-label="Edit: ${esc(label)}"><b>${esc(label)}</b><span class="pl-e">${v ? "Edit" : "Add"}</span></button><p class="${v ? "" : "mut"}">${v ? telText(v) : esc(hint)}</p></div>`;
  }).join(""); };
  $(box).addEventListener("click", e => {
    if (e.target.closest(".pl-x")) { B.edit = null; document.activeElement?.blur(); renderAll(); }
    else if (e.target.closest(".pl-go")) { B.edit = e.target.closest(".pl").dataset.k; document.activeElement?.blur(); B.render(); $(box).querySelector("textarea")?.focus(); }
  });
  $(box).addEventListener("submit", async e => {
    e.preventDefault();
    const k = e.target.dataset.k, rec = { id: prefix + k, title: lines.find(x => x[0] === k)[1], body: e.target.querySelector("textarea").value.trim() };
    const i = S.docs.findIndex(d => d.id === rec.id); if (i >= 0) S.docs[i] = rec; else S.docs.push(rec);
    B.edit = null; document.activeElement?.blur(); renderAll();
    await run(sb.from("docs").upsert(rec));
  });
  return B;
}

// ---------- groceries ----------
// The grocery list is a checklist like any other, so it needs no setup. Ticking an item off keeps it as a usual item,
// one tap from going back on the list.
const GROC = "Groceries", UPKEEP = "Home upkeep";
// Checklists with a page of their own, which stay out of the sections' lists.
const ownPage = n => n === GROC || (!EVERYDAY && n === UPKEEP);
const groc = () => S.tasks.filter(t => t.checklist === GROC);
const gkey = t => t.title.trim().toLowerCase();
function renderGroceries(){
  const all = groc(), buy = all.filter(t => !t.done).sort((a, b) => a.title.localeCompare(b.title)), on = new Set(buy.map(gkey)), seen = new Set();
  // One chip per name, newest first, leaving out anything already on the list.
  const had = all.filter(t => t.done).sort((a, b) => String(b.done_at || "").localeCompare(String(a.done_at || ""))).filter(t => !on.has(gkey(t)) && !seen.has(gkey(t)) && seen.add(gkey(t)));
  $("togro").hidden = !buy.length; $("gron").textContent = `Groceries · ${buy.length} to buy`;
  $("grlist").innerHTML = buy.length ? AISLES.map(a => [a, buy.filter(t => aisle(t.title) === a)]).filter(([, l]) => l.length).map(([a, l]) =>
    `<section class="grsec"><h3>${esc(a)}</h3><ul>${l.map(t => `<li class="gr" data-id="${esc(t.id)}"><label><input type="checkbox" class="grck"><span>${esc(t.title)}</span></label><button type="button" class="grx" aria-label="Remove ${esc(t.title)}">×</button></li>`).join("")}</ul></section>`).join("")
    : `<p class="empty">Nothing to buy. Type what you need above${had.length ? ", or tap a usual item below" : ". Commas add several at once"}.</p>`;
  if (!had.length) S.grEdit = false;
  $("grusual").hidden = !had.length; $("gredit").setAttribute("aria-pressed", !!S.grEdit); $("gredit").textContent = S.grEdit ? "Done" : "Edit";
  $("grusualh").textContent = S.grEdit ? "Tap one to take it off this list for good." : "Things you've bought before. Tap one to put it back on the list.";
  $("grchips").innerHTML = had.slice(0, 60).map(t => `<button type="button" data-id="${esc(t.id)}"${S.grEdit ? ` class="out" aria-label="Remove ${esc(t.title)} from usual items"` : ""}>${S.grEdit ? "×" : "+"} ${esc(t.title)}</button>`).join("");
}
async function setBought(ids, done){
  const patch = { done, done_at: done ? new Date().toISOString() : null };
  for (const t of S.tasks) if (ids.includes(t.id)) Object.assign(t, patch);
  renderGroceries();
  await run(sb.from("tasks").update(patch).in("id", ids));
}
async function addGroceries(names){
  const back = [], rows = [];
  for (const n of names) {
    const same = groc().filter(t => gkey(t) === n.toLowerCase());
    if (same.some(t => !t.done)) continue;
    if (same.length) back.push(same[0].id); else rows.push({ title:n, checklist:GROC, area:"Home & help", owner:"Both" });
  }
  if (back.length) await setBought(back, false);
  if (!rows.length) return;
  const made = await run(sb.from("tasks").insert(rows).select());
  if (Array.isArray(made)) { for (const r of made) if (!S.tasks.some(t => t.id === r.id)) S.tasks.push(r); renderAll(); }
}
$("grf").addEventListener("submit", e => { e.preventDefault(); const names = groceryItems($("gri").value); $("gri").value = ""; if (names.length) addGroceries(names); });
$("grlist").addEventListener("change", e => {
  const li = e.target.classList.contains("grck") && e.target.closest(".gr"); if (!li) return;
  const t = S.tasks.find(x => x.id === li.dataset.id); if (!t) return;
  setBought([t.id], true); toast("Got " + t.title, () => setBought([t.id], false));
});
$("grlist").addEventListener("click", e => { const x = e.target.closest(".grx"); if (x) removeTask(x.closest(".gr").dataset.id); });
$("gredit").addEventListener("click", () => { S.grEdit = !S.grEdit; renderGroceries(); });
$("grchips").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const t = S.tasks.find(x => x.id === b.dataset.id); if (!t) return;
  if (!S.grEdit) { setBought([t.id], false); return; }
  // Every copy of the name goes, or an older one would take its place.
  const gone = groc().filter(x => x.done && gkey(x) === gkey(t)), ids = gone.map(x => x.id);
  S.tasks = S.tasks.filter(x => !ids.includes(x.id)); renderAll();
  run(sb.from("tasks").delete().in("id", ids));
  toast("Removed " + t.title, () => run(sb.from("tasks").insert(gone)).then(loadAll));
});
$("togro").addEventListener("click", () => { showView("house"); showHousehold("Groceries"); });

// ---------- care sheet ----------
// What someone looking after the older child needs, kept as docs rows ("care:<key>") and sent as a plain message.
const CARE = [
  ["day","A normal day","Wake-up, meals, nap and bedtime, and how each one goes"],
  ["food","Food and allergies","What's fine to eat, what isn't, and snacks"],
  ["health","Medicines and health","What, how much and when, and where it's kept"],
  ["comfort","What helps when upset","Favorite toy, songs, what calms things down"],
  ["rules","House rules","Screens, sweets, and what's off limits"],
  ["school","School or daycare","Drop-off and pick-up times, and who is allowed to pick up"],
  ["doctor","Doctor","Name and phone, and the nearest urgent care"],
  ["call","Who to call","Both of you first, then someone nearby"],
  ["house","Around the house","Wi-Fi, spare key, first aid kit, car seat"]
];
const care = lineBlock("kcarel", "care:", CARE);
function renderCare(){
  $("kcare").hidden = S.kid !== KIDS[0];
  $("kcaren").textContent = `${care.filled()} of ${CARE.length} filled in`;
  care.render();
}
$("kcarego").addEventListener("click", async () => {
  if (!care.filled()) { failAt = 0; toast("Fill in at least one line first."); return; }
  const text = sheetText("Care sheet for " + KIDS[0], CARE.map(([k, label]) => [label, care.val(k)]), $("kcarex").value);
  const copy = async () => { await navigator.clipboard.writeText(text); toast("Copied. Paste it into a message or an email."); };
  try { if (navigator.share) await navigator.share({ text }); else await copy(); }
  catch (e) {
    if (e && e.name === "AbortError") return;
    try { await copy(); } catch { failAt = 0; toast("Couldn't open the share menu or copy it. Try again."); }
  }
});

// ---------- who has the older child ----------
// Docs rows, so it needs no setup: "kidweek:1" to "kidweek:5" are the usual Monday to Friday, and "kidday:<date>" is a day
// that's different (see kidDay). One row a day, so two phones can change different days at once.
const KNAMES = ["Monday","Tuesday","Wednesday","Thursday","Friday"];
const kdoc = id => S.docs.find(d => d.id === id);
const kdayOf = d => kidDay(kdoc("kidweek:" + parse(d).getDay())?.body, kdoc("kidday:" + d)?.body, closures().find(c => closedDays(c.body, d, d).length)?.title);
const kwho = n => n === "Both" ? "both of you" : n;
const kshort = d => parse(d).toLocaleDateString(undefined, { weekday:"short", month:"short", day:"numeric" });
const kline = v => [v.closed && "no school" + (v.reason ? ` (${v.reason})` : ""), ...KSLOTS.map(([k, label]) => v[k] && label.toLowerCase() + " " + kwho(v[k])), v.note].filter(Boolean).join(" · ");
// Days in the next two weeks with no school and nobody down for them.
const kneed = () => Array.from({ length:15 }, (_, n) => addDays(today(), n)).filter(d => parse(d).getDay() % 6 && kdayOf(d).need);
// Anyone typed in before can be picked again.
function kpeople(){
  const used = S.docs.filter(d => /^kid(week|day):/.test(d.id)).flatMap(d => { const v = kidParse(d.body); return KSLOTS.map(([k]) => v[k]); });
  return [...new Set([...WHO.slice(1), "Both", ...used.filter(Boolean).sort((a, b) => a.localeCompare(b))])];
}
function kform(id, name, v, off){
  const day = id.startsWith("kidday:"), names = kpeople();
  return `<form class="pl edit kd-f${v.closed ? " shut" : ""}" data-id="${esc(id)}"><b>${esc(name)}</b>
${day ? `<label class="chk"><input type="checkbox" class="kd-c"${v.closed ? " checked" : ""}> No school${off ? ` (${esc(off)})` : " this day"}</label>` : ""}
<div class="g">${KSLOTS.map(([k, label]) => `<label class="ks-${k}">${k === "day" ? "Daytime (no school)" : label}<select data-ks="${k}"><option value="">Not set</option>${names.map(n => `<option value="${esc(n)}"${n === v[k] ? " selected" : ""}>${n === "Both" ? "Both of you" : esc(n)}</option>`).join("")}<option value="+">Someone else…</option></select><input data-ko="${k}" placeholder="Their name" aria-label="${label}: their name" autocomplete="off" hidden></label>`).join("")}</div>
<label>Note<input data-kn value="${esc(v.note)}" placeholder="e.g. Half day, out at noon" autocomplete="off"></label>
<div class="acts">${day && kdoc(id) ? `<button type="button" class="del kd-r">Back to the usual</button>` : ""}<span class="row"><button type="button" class="kd-x">Cancel</button><button class="kd-s">Save</button></span></div></form>`;
}
function renderPlan(){
  const need = kneed(), now = today(), set = S.docs.some(d => d.id.startsWith("kidweek:")), any = set || S.docs.some(d => d.id.startsWith("kidday:") && d.id.slice(7) >= now);
  const line = parse(now).getDay() % 6 ? kline(kdayOf(now)) : "";
  $("tokid").hidden = !line || !any; $("tokidn").textContent = `${KIDS[0]} today: ${line}`;
  $("toneed").hidden = !need.length;
  if (need.length) $("toneedn").textContent = `No school ${kshort(need[0])}. Who has ${KIDS[0]}?${need.length > 1 ? ` (and ${need.length - 1} more day${need.length > 2 ? "s" : ""})` : ""}`;
  $("kwho").hidden = S.kid !== KIDS[0];
  $("kwhon").textContent = need.length ? `${need.length} day${need.length > 1 ? "s" : ""} to cover` : set ? "" : "Not set up yet";
  const usual = !!S.kusual, week = kidWeek(S.kweek || now), here = kidWeek(now)[0];
  for (const b of $("kwseg").children) b.setAttribute("aria-pressed", String((b.dataset.w === "usual") === usual));
  $("kwnav").hidden = usual; $("kwt").textContent = `${week[0] === here ? (week[0] > now ? "Next week, " : "This week, ") : ""}${fmt(week[0])} to ${fmt(week[4])}`;
  $("kwp").disabled = week[0] <= here;
  $("kwhint").textContent = usual ? "What a normal week looks like. Every week starts from this." : set ? "Tap a day to change just that day." : "Start with Usual week, so you only fill it in once. Then change single days here.";
  $("kwl").innerHTML = KNAMES.map((name, i) => {
    const d = week[i], id = usual ? "kidweek:" + (i + 1) : "kidday:" + d, v = usual ? kidDay(kdoc(id)?.body) : kdayOf(d), title = usual ? name : kshort(d);
    if (S.kedit === id) return kform(id, title, v, usual ? "" : closures().find(c => closedDays(c.body, d, d).length)?.title);
    const bits = KSLOTS.filter(([k]) => v[k]).map(([k, label]) => `<span><small>${label}</small> ${esc(v[k] === "Both" ? "Both of you" : v[k])}</span>`).join("");
    return `<div class="pl kd${!usual && d === now ? " now" : ""}" data-id="${esc(id)}"><button type="button" class="pl-go" aria-label="Change ${esc(title)}"><b>${esc(title)}${!usual && d === now ? " · Today" : ""}</b><span class="pl-e">${bits || v.closed ? "Edit" : "Add"}</span></button>
${v.closed ? `<p class="kd-shut">No school${v.reason ? ": " + esc(v.reason) : ""}</p>` : ""}${v.need ? `<p class="kd-need">Nobody is down for the daytime yet.</p>` : ""}
${bits ? `<div class="kd-b">${bits}</div>` : v.closed ? "" : `<p class="mut">Nothing set</p>`}${v.note ? `<p class="mut">${esc(v.note)}</p>` : ""}${!usual && v.own ? `<p class="mut">Different from the usual week</p>` : ""}</div>`;
  }).join("");
}
function kclose(){ S.kedit = null; document.activeElement?.blur(); renderAll(); }
function openPlan(d, edit){ showKid(KIDS[0]); showView("kids"); $("kwho").open = true; S.kusual = false; S.kweek = d; S.kedit = edit ? "kidday:" + d : null; document.activeElement?.blur(); renderAll(); $("kwho").scrollIntoView({ block:"start" }); }
$("kwseg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.kusual = b.dataset.w === "usual"; kclose(); } });
const moveWeek = n => { S.kweek = addDays(kidWeek(S.kweek || today())[0], 7 * n); kclose(); };
$("kwp").addEventListener("click", () => moveWeek(-1));
$("kwn").addEventListener("click", () => moveWeek(1));
$("kwl").addEventListener("click", e => {
  if (e.target.closest(".kd-x")) kclose();
  else if (e.target.closest(".kd-r")) {
    const d = kdoc(e.target.closest(".kd-f").dataset.id); if (!d) return;
    S.docs = S.docs.filter(x => x !== d); kclose();
    run(sb.from("docs").delete().eq("id", d.id));
    toast("Back to the usual", () => run(sb.from("docs").upsert({ id:d.id, title:d.title, body:d.body })).then(loadAll));
  } else if (e.target.closest(".pl-go")) { S.kedit = e.target.closest(".kd").dataset.id; document.activeElement?.blur(); renderPlan(); $("kwl").querySelector(".kd-f select, .kd-f input")?.focus({ preventScroll:true }); }
});
$("kwl").addEventListener("change", e => {
  const f = e.target.closest(".kd-f"); if (!f) return;
  if (e.target.matches(".kd-c")) f.classList.toggle("shut", e.target.checked);
  else if (e.target.dataset.ks) { const o = f.querySelector(`[data-ko="${e.target.dataset.ks}"]`); o.hidden = e.target.value !== "+"; if (!o.hidden) o.focus(); }
});
$("kwl").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, id = f.dataset.id, d = id.slice(7), v = { note: f.querySelector("[data-kn]").value };
  for (const [k] of KSLOTS) { const s = f.querySelector(`[data-ks="${k}"]`).value; v[k] = s === "+" ? f.querySelector(`[data-ko="${k}"]`).value : s; }
  if (id.startsWith("kidday:")) {
    const shut = f.querySelector(".kd-c").checked, off = closures().some(c => closedDays(c.body, d, d).length);
    v.school = shut === off ? "" : shut ? "closed" : "open";
    if (shut) v.drop = v.pick = "";
  }
  const rec = { id, title: "Who has " + KIDS[0] + ": " + (id.startsWith("kidday:") ? d : KNAMES[id.slice(8) - 1]), body: kidBody(v) };
  const i = S.docs.findIndex(x => x.id === id); if (i >= 0) S.docs[i] = rec; else S.docs.push(rec);
  kclose();
  await run(sb.from("docs").upsert(rec));
});
$("tokid").addEventListener("click", () => openPlan(today()));
$("toneed").addEventListener("click", () => { const d = kneed()[0]; if (d) openPlan(d, true); });

// ---------- bag lists ----------
// Ordinary checklists whose name ends in "bag" (or "packing list"). Ticking means packed, and Start again unticks them all.
const BAGS = [
  ["School bag","Eshaan",["Lunch and snack","Water bottle","Spare clothes","Jacket","Sun hat","Nap blanket","Forms to hand in"]],
  ["Diaper bag","Baby",["Diapers","Wipes","Changing pad","Diaper cream","Spare baby clothes","Burp cloths","Bottle and milk","Swaddle or blanket","Bags for dirty things","Spare top for you"]],
  ["Hospital bag","Baby",["ID and insurance card","Birth wishes","Phone charger, long cable","Toiletries","Robe and slippers","Comfortable clothes","Going-home outfit","Snacks and water bottle","Pillow","Baby's going-home outfit","Baby blanket","Car seat, fitted in the car","Change of clothes for your partner"]]
];
const hasList = n => listNames().some(x => x.toLowerCase() === n.toLowerCase());
function renderBags(){
  const l = listNames().filter(n => isBag(n) && !isAddr(n) && listArea(n) === S.kid), add = BAGS.filter(([n, kid]) => kid === S.kid && !hasList(n));
  $("kbagn").textContent = l.length ? `${l.length} list${l.length > 1 ? "s" : ""}` : "Not set up yet";
  $("kbagl").innerHTML = l.map(listHtml).join(""); fillFiles($("kbagl"));
  $("kbagadd").innerHTML = add.map(([n]) => `<button type="button" data-n="${esc(n)}">+ ${esc(n)}</button>`).join(""); $("kbagadd").hidden = !add.length;
}
$("kbagadd").addEventListener("click", async e => {
  const b = e.target.closest("button"), bag = b && BAGS.find(([n]) => n === b.dataset.n); if (!bag || hasList(bag[0])) return;
  b.disabled = true; S.openLists.add(bag[0]);
  const made = await run(sb.from("tasks").insert(bag[2].map(title => ({ title, checklist:bag[0], area:bag[1], owner:"Both" }))).select());
  if (Array.isArray(made)) { for (const r of made) if (!S.tasks.some(t => t.id === r.id)) S.tasks.push(r); renderAll(); } else b.disabled = false;
});
async function setPacked(ids, patch){
  for (const t of S.tasks) if (ids.includes(t.id)) Object.assign(t, patch);
  renderAll(); await run(sb.from("tasks").update(patch).in("id", ids));
}
document.addEventListener("click", e => {
  const b = e.target.closest(".bagre"); if (!b) return;
  const ids = S.tasks.filter(t => t.checklist === b.closest(".lf").dataset.list && t.done).map(t => t.id), at = new Date().toISOString();
  document.activeElement?.blur(); setPacked(ids, { done:false, done_at:null });
  toast("Ready to pack again", () => setPacked(ids, { done:true, done_at:at }));
});

// ---------- house file ----------
// Key facts are docs rows ("home:<key>"). Each appliance is a docs row too ("thing:<id>"): its name is the title and
// the rest is plain "Label: value" lines (see thingParse). Upkeep is the "Home upkeep" checklist. None of it needs setup.
const FACTS = [
  ["water","Main water shutoff","Where it is and which way to turn it"],
  ["gas","Gas shutoff","Where the meter is and where the wrench is kept"],
  ["power","Electrical panel","Where it is, the main breaker, and what each breaker runs"],
  ["heat","Heating and hot water","Where the units are, the filter size, and how to reset them"],
  ["drain","Drains and sewer","Where the cleanout is, and any sump pump or yard drains"],
  ["alarms","Smoke and CO alarms","Where each one is and which batteries they take"],
  ["safety","Emergency supplies","Fire extinguishers, first aid kit, earthquake kit, flashlights"],
  ["trash","Trash and recycling","Pick-up day and where the bins go"],
  ["utilities","Utilities","Power, water, internet and trash: the company and its phone number"],
  ["insurance","Home insurance","Company, agent's phone, and how to start a claim"],
  ["keys","Keys and openers","Who has a key, and where the spares and remotes are"],
  ["paint","Paint and finishes","Room, brand, color name and number, and sheen"],
  ["sizes","Sizes worth knowing","Filters, light bulbs, and window and door measurements"]
];
const facts = lineBlock("hfl", "home:", FACTS);
const THINGS = ["Water heater","Furnace or heat pump","Refrigerator","Range or cooktop","Oven","Dishwasher","Washer","Dryer","Range hood","Garage door opener","Sump pump","Electrical panel","Roof"];
const things = () => S.docs.filter(d => d.id.startsWith("thing:")).sort((a, b) => a.title.localeCompare(b.title));
const safeLink = u => /^https:\/\/\S+$/i.test(String(u || "").trim()) ? String(u).trim() : "";
function warrantyText(w){ return !w ? "" : !isDay(w) ? "Warranty: " + w : days(w) < 0 ? "Warranty ended " + fmt(w) : "Warranty until " + fmt(w); }
function thingCard(d){
  const t = thingParse(d.body), open = S.openThing === d.id, link = safeLink(t.link);
  const f = (k, label, type = "text", ph = "") => `<label>${label}<input data-th="${k}" type="${type}" value="${esc(type === "date" && !isDay(t[k]) ? "" : t[k])}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  const sub = [t.where, t.model].filter(Boolean).join(" · "), bits = [warrantyText(t.warranty) && esc(warrantyText(t.warranty)), t.serial && "Serial " + esc(t.serial), isDay(t.installed) && "Installed " + esc(fmt(t.installed)), link && `<a href="${esc(link)}" target="_blank" rel="noopener">Manual or receipt</a>`].filter(Boolean);
  return `<article class="ct th" data-id="${esc(d.id)}">
<div class="cth"><button type="button" class="ctn th-go" aria-expanded="${open}"><b>${esc(d.title || "New appliance")}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</button></div>
${!open ? `${bits.length ? `<p class="ctd">${bits.join(" · ")}</p>` : `<p class="ctd">Tap to add the model, serial number and warranty.</p>`}${t.notes ? `<p class="nt">${telText(t.notes)}</p>` : ""}`
: `<form class="edit th-f"><div class="g"><label>Name<input data-th="name" value="${esc(d.title)}" autocomplete="off" required></label>${f("where", "Where it is", "text", "e.g. Garage")}</div>
<div class="g">${f("model", "Brand and model")}${f("serial", "Serial number")}</div>
<div class="g">${f("installed", "Bought or installed", "date")}${f("warranty", "Warranty ends", "date")}</div>
${f("link", "Link to the manual or receipt", "url", "https://…")}
<label>Notes<textarea data-th="notes" rows="3" placeholder="Filter size, who services it, anything to remember">${esc(t.notes)}</textarea></label>
<div class="acts"><button type="button" class="del th-del">Delete</button><span class="row"><button type="button" class="th-x">Cancel</button><button class="th-s">Save</button></span></div></form>`}
</article>`;
}
function renderThings(){
  const l = things(), have = new Set(l.map(d => d.title.trim().toLowerCase())), sug = THINGS.filter(n => !have.has(n.toLowerCase()));
  $("thsug").innerHTML = sug.map(n => `<button type="button" data-n="${esc(n)}">+ ${esc(n)}</button>`).join("");
  $("things").innerHTML = l.length ? l.map(thingCard).join("") : `<p class="empty">Nothing here yet. Tap one above to start its card, then add the model and serial number from its label.</p>`;
}
async function addThing(name){
  const rec = { id:"thing:" + crypto.randomUUID(), title: name.slice(0, 80), body:"" };
  S.docs.push(rec); S.openThing = rec.id; document.activeElement?.blur(); renderAll();
  const el = q1(`.th[data-id="${CSS.escape(rec.id)}"]`); el?.scrollIntoView({ block:"center" }); el?.querySelector("[data-th=where]")?.focus();
  await run(sb.from("docs").upsert(rec));
}
$("thf").addEventListener("submit", e => { e.preventDefault(); const n = $("thn").value.trim(); $("thn").value = ""; if (n) addThing(n); });
$("thsug").addEventListener("click", e => { const b = e.target.closest("button"); if (b) addThing(b.dataset.n); });
$("things").addEventListener("click", async e => {
  const card = e.target.closest(".th"); if (!card) return; const id = card.dataset.id;
  if (e.target.closest(".th-go")) { S.openThing = S.openThing === id ? null : id; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".th-x")) { S.openThing = null; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".th-del")) {
    const d = S.docs.find(x => x.id === id); if (!d) return;
    S.openThing = null; document.activeElement?.blur(); S.docs = S.docs.filter(x => x.id !== id); renderAll();
    await run(sb.from("docs").delete().eq("id", id));
    toast("Deleted " + d.title, () => run(sb.from("docs").upsert({ id:d.id, title:d.title, body:d.body })).then(loadAll));
  }
});
$("things").addEventListener("submit", async e => {
  e.preventDefault();
  const card = e.target.closest(".th"), v = {}; for (const i of e.target.querySelectorAll("[data-th]")) v[i.dataset.th] = i.value.trim();
  if (!v.name) return;
  if (v.link && !safeLink(v.link)) { status("Links need to start with https://", true); e.target.querySelector("[data-th=link]").focus(); return; }
  status("");
  const rec = { id: card.dataset.id, title: v.name.slice(0, 80), body: thingBody(v) };
  const i = S.docs.findIndex(d => d.id === rec.id); if (i >= 0) S.docs[i] = rec; else S.docs.push(rec);
  S.openThing = null; document.activeElement?.blur(); renderAll();
  await run(sb.from("docs").upsert(rec));
});

// ---------- items to buy ----------
// What you're shopping for, with where to buy it and a price check that runs outside the app (see README).
// The app writes the "want:" row. The price check writes the matching "wantp:" row: name, picture, stores and prices.
// There are two lists that work the same way: the house tab's, and one for baby things under Kids > Baby ("place" says which).
const WPLACES = { house:{ root:$("r-want") }, baby:{ root:$("kbuy") } };
const wantPlace = w => w.place === "baby" ? "baby" : "house";
for (const [p, { root }] of Object.entries(WPLACES)) root.insertAdjacentHTML("beforeend", `<p class="hint">Paste a link or a name. Stores and prices fill in by themselves, usually within a day.</p>
<form class="kadd wtf"><input class="wti" autocomplete="off" enterkeyhint="done" placeholder="Paste a link, or type an item" aria-label="Link or name of an item to buy">
<input class="wtc" list="wtcats-${p}" autocomplete="off" placeholder="Section, e.g. ${p === "baby" ? "Stroller" : "Rugs"} (optional)" aria-label="Section"><button>Add</button></form>
<datalist id="wtcats-${p}"></datalist><div class="wants"></div>
<details class="tp-done wtdone" hidden><summary>Bought (<span class="wtdn">0</span>)</summary><div class="wtdl"></div></details>`);
const wants = () => S.docs.filter(d => d.id.startsWith("want:")).map(d => {
  const w = wantParse(d.body), fd = S.docs.find(x => x.id === "wantp:" + d.id.slice(5)), found = fd ? wantParse(fd.body) : {};
  return { ...w, id:d.id, typed:d.title, found, name: d.title || found.name || (w.link ? linkName(w.link) : "New item") };
}).sort((a, b) => String(b.added || "").localeCompare(String(a.added || "")));
const wantDay = s => isDay(s) ? fmt(s) : "";
// Closed, an item is one short row. Tapping it shows the stores and details, and Edit shows the boxes to fill in.
function wantCard(w){
  const open = S.openWant === w.id, edit = open && S.wtEdit, f = w.found, stores = wantStores(f), { best, sale, hit, off } = wantDeal(w, f), img = safeLink(f.img), link = safeLink(w.link), usual = price(f.usual), low = f.low && price(f.low.p), checked = wantDay(f.at);
  const tag = w.bought || w.out ? "" : hit ? `<span class="wtsale">At your price</span>` : sale ? `<span class="wtsale">Sale, ${off}% off usual</span>` : "";
  const facts = [usual && `Usually ${money2(usual)}`, low && `Lowest seen ${money2(low)}${f.low.d ? ` (${esc(f.low.d)})` : ""}`, price(w.target) && `Watching for ${money2(price(w.target))}`].filter(Boolean);
  const input = (k, label, type, extra = "") => `<label>${label}<input data-wt="${k}" type="${type}" value="${esc(w[k] ?? "")}" ${extra}></label>`;
  return `<article class="ct wt${sale && !w.bought && !w.out ? " hot" : ""}" data-id="${esc(w.id)}">
<button type="button" class="wthd" aria-expanded="${open}"><span class="wtimg" aria-hidden="true">🛍️${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</span><span class="wtn"><b>${esc(w.name)}</b>${tag}<span class="wtbest">${best ? `<strong>${esc(money2(best.p))}</strong> at ${esc(best.s)}${open && best.net < best.p ? `<br>${esc(money2(best.net))} after ${esc(best.back)}% back` : ""}` : stores.some(s => s.ok !== false) ? `See price at ${esc(stores.find(s => s.ok !== false).s)}` : stores.length ? "Sold out everywhere we looked" : "Waiting for the first price check"}</span></span></button>
${stores.length && open && !edit ? `<ul class="wtst">${stores.map(s => { const u = safeLink(s.url), p = price(s.p), inner = `<span><b>${esc(s.s)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ""}</span><span class="wtp">${p ? esc(money2(p)) : "See price"}${s.ok === false ? "<small>Sold out</small>" : p && afterBack(s) < p ? `<small>${esc(money2(afterBack(s)))} after ${esc(s.back)}% back</small>` : ""}</span>`;
    return `<li class="${s.ok === false ? "out" : ""}">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${inner}</a>` : `<div>${inner}</div>`}</li>`; }).join("")}</ul>` : ""}
${open && !edit && (facts.length || checked) ? `<p class="ctd">${facts.join(" · ")}${checked ? `${facts.length ? "<br>" : ""}Prices checked ${esc(checked)}. Confirm at the store before you buy.` : ""}</p>` : ""}
${open && !edit ? [f.note, w.notes].filter(Boolean).map(x => `<p class="nt">${esc(x)}</p>`).join("") : ""}
${!stores.length && link && open && !edit ? `<p class="ctd"><a href="${esc(link)}" target="_blank" rel="noopener">Open your link</a></p>` : ""}
${open && !edit ? `<div class="acts"><button type="button" class="wt-edit">Edit</button><span class="row">${w.cat && !w.bought && (w.out || wantSpecs([w]).length) ? `<button type="button" class="wt-out">${w.out ? "Consider again" : "Rule out"}</button>` : ""}<button type="button" class="wt-buy">${w.bought ? "Not bought yet" : "Bought it"}</button></span></div>` : ""}
${edit ? `<form class="edit wt-f"><label>Name<input data-wt="typed" value="${esc(w.typed)}" placeholder="${esc(f.name || "Filled in by the price check")}" autocomplete="off"></label>
<div class="g"><label>List<select data-wt="place"><option value="house"${wantPlace(w) === "house" ? " selected" : ""}>New house</option><option value="baby"${wantPlace(w) === "baby" ? " selected" : ""}>Kids, Baby</option></select></label><label>Section<input data-wt="cat" list="wtcats-${wantPlace(w)}" value="${esc(w.cat || "")}" placeholder="Optional" autocomplete="off"></label></div>
<div class="g">${input("target", "Tell us at or under $", "number", 'inputmode="decimal" min="0" step="0.01" placeholder="Optional"')}${input("link", "Your link", "url", 'inputmode="url" placeholder="https://…"')}</div>
<label>Notes<textarea data-wt="notes" rows="2" placeholder="Size, color, needs the battery included">${esc(w.notes || "")}</textarea></label>
<div class="acts"><button type="button" class="del wt-del">Delete</button><span class="row"><button type="button" class="wt-x">Cancel</button><button class="wt-s">Save</button></span></div></form>` : ""}
</article>`;
}
// Options in one category next to each other: picture, price and whatever details the price check found.
function wantCompare(l){
  const deals = l.map(w => wantDeal(w, w.found)), low = Math.min(...deals.map(d => d.best ? d.best.net : Infinity));
  const tr = (label, cells) => `<tr><th scope="row">${esc(label)}</th>${cells.map(c => `<td>${c}</td>`).join("")}</tr>`;
  return `<div class="scroll"><table class="cmp"><thead><tr><td></td>${l.map(w => `<th scope="col">${safeLink(w.found.img) ? `<img src="${esc(safeLink(w.found.img))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}${esc(w.name)}</th>`).join("")}</tr></thead><tbody>
${tr("Best price", deals.map(({ best }) => best ? `<span class="${best.net === low ? "low" : ""}">${esc(money2(best.net))}</span><small>${esc(best.s)}${best.net < best.p ? `, after ${esc(best.back)}% back` : ""}</small>` : "—"))}
${tr("Usually", l.map(w => price(w.found.usual) ? esc(money2(price(w.found.usual))) : "—"))}
${wantSpecs(l).map(r => tr(r.label, r.values.map(v => esc(v) || "—"))).join("")}</tbody></table></div>`;
}
const wtOpen = new Set();   // categories, comparisons and ruled-out lists left open
function wantGroup(g, only, place){
  if (!g.cat) return only ? g.on.map(wantCard).join("") : `<section class="wtg"><h3>Everything else</h3>${g.on.map(wantCard).join("")}</section>`;
  const fold = (kind, label, html) => { const k = place + ":" + kind + ":" + g.cat.toLowerCase(); return `<details class="tp-done" data-k="${esc(k)}"${wtOpen.has(k) ? " open" : ""}><summary>${label}</summary>${html}</details>`; };
  const n = g.on.length, k = place + ":cat:" + g.cat.toLowerCase(), best = g.on.map(w => wantDeal(w, w.found).best).filter(Boolean)[0], sales = g.on.filter(w => wantDeal(w, w.found).sale).length;
  return `<details class="wtcat" data-k="${esc(k)}"${wtOpen.has(k) ? " open" : ""}><summary><span><b>${esc(g.cat)}</b><small>${[`${n} ${g.choose ? "option" : "item"}${n === 1 ? "" : "s"}`, g.choose && best && "from " + money2(best.p)].filter(Boolean).join(" · ")}</small></span>${sales ? `<span class="wtsale">${sales} on sale</span>` : ""}</summary>
${g.choose && n > 1 ? fold("cmp", "Compare side by side", wantCompare(g.on)) : ""}${g.on.map(wantCard).join("")}
<button type="button" class="wt-add sec" data-cat="${esc(g.cat)}">+ Add ${g.choose ? "an option" : "an item"}</button>${g.out.length ? fold("out", `Ruled out (${g.out.length})`, g.out.map(wantCard).join("")) : ""}</details>`;
}
function renderWants(){
  const all = EVERYDAY ? [] : wants(), deals = all.filter(w => !w.bought && !(w.cat && w.out) && wantDeal(w, w.found).sale);
  for (const [p, { root }] of Object.entries(WPLACES)) {
    const q = c => root.querySelector("." + c), mine = all.filter(w => wantPlace(w) === p), on = mine.filter(w => !w.bought), done = mine.filter(w => w.bought), groups = wantGroups(on);
    $("wtcats-" + p).innerHTML = [...new Set(mine.map(w => w.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(c => `<option value="${esc(c)}"></option>`).join("");
    q("wants").innerHTML = on.length ? groups.map(g => wantGroup(g, groups.length === 1, p)).join("") : `<p class="empty">Nothing here yet. Paste a link, or type what you're looking for.</p>`;
    q("wtdone").hidden = !done.length; q("wtdn").textContent = done.length; q("wtdl").innerHTML = done.map(wantCard).join("");
    if (p === "baby") { const n = on.length, d = deals.filter(w => wantPlace(w) === p).length; $("kbuyn").textContent = `${n} item${n === 1 ? "" : "s"}${d ? ` · ${d} on sale` : ""}`; }
  }
  $("kbuy").hidden = EVERYDAY || S.kid !== "Baby";
  const d = deals[0] && wantDeal(deals[0], deals[0].found);
  $("towant").hidden = !deals.length; $("towant").dataset.p = deals.length ? wantPlace(deals[0]) : "";
  $("wtn").textContent = deals.length === 1 ? `${deals[0].name}: ${money2(d.best.p)} at ${d.best.s}` : `${deals.length} items to buy are on sale`;
}
function showWants(p){ if (p === "baby") { showKid("Baby"); showView("kids"); $("kbuy").open = true; renderAll(); $("kbuy").scrollIntoView({ block:"start" }); } else { showView("reno"); showR("want"); } }
// "robot vacuum" joins an existing "Robot vacuum" instead of starting a second one.
function wantCat(v, place){ v = String(v || "").replace(/\s+/g, " ").trim().slice(0, 60); return wants().find(w => wantPlace(w) === place && (w.cat || "").toLowerCase() === v.toLowerCase())?.cat || v; }
async function saveWant(id, title, w){
  const body = JSON.stringify({ link:w.link || "", target:price(w.target), notes:w.notes || "", place:wantPlace(w), cat:wantCat(w.cat, wantPlace(w)), out:!!w.out, bought:w.bought || null, added:w.added }), rec = { id, title, body };
  const i = S.docs.findIndex(d => d.id === id); if (i >= 0) S.docs[i] = rec; else S.docs.push(rec);
  S.openWant = null; document.activeElement?.blur(); renderAll();
  return run(sb.from("docs").upsert(rec));
}
// The open card's boxes on top of what's saved, or null if the link can't be used.
function wantForm(card){
  const v = { ...wants().find(x => x.id === card.dataset.id) }; for (const i of card.querySelectorAll("[data-wt]")) v[i.dataset.wt] = i.value.trim();
  if (v.link && !safeLink(v.link)) { status("Links need to start with https://", true); card.querySelector("[data-wt=link]").focus(); return null; }
  status(""); v.typed = v.typed.slice(0, 120); return v;
}
// The section box appears once there's something to add.
function wantAdding(f){ f.classList.toggle("on", !!(f.querySelector(".wti").value.trim() || f.querySelector(".wtc").value)); }
async function addWant(place, f){
  const box = f.querySelector(".wti"), sec = f.querySelector(".wtc"), t = wantTyped(box.value); if (!t.link && !t.name) return;
  if (t.link && !safeLink(fixUrl(t.link))) { status("That link doesn't look right. Copy it again from the store's page.", true); return; }
  const cat = wantCat(sec.value, place); status(""); box.value = sec.value = ""; wantAdding(f); if (cat) wtOpen.add(place + ":cat:" + cat.toLowerCase());
  if (await saveWant("want:" + crypto.randomUUID(), t.name.slice(0, 120), { link:t.link && fixUrl(t.link), place, cat, added:new Date().toISOString() })) toast("Added. Stores and prices fill in at the next price check.");
}
for (const [place, { root }] of Object.entries(WPLACES)) {
root.addEventListener("input", e => { const f = e.target.closest(".wtf"); if (f) wantAdding(f); });
// A picture the store no longer serves (or no signal) leaves the plain icon showing.
root.addEventListener("error", e => { if (e.target.tagName === "IMG") e.target.remove(); }, true);
root.addEventListener("toggle", e => { const k = e.target.dataset?.k; if (k) e.target.open ? wtOpen.add(k) : wtOpen.delete(k); }, true);
root.addEventListener("click", async e => {
  const add = e.target.closest(".wt-add"), f = root.querySelector(".wtf"); if (add) { f.querySelector(".wtc").value = add.dataset.cat; wantAdding(f); f.scrollIntoView({ block:"center" }); f.querySelector(".wti").focus(); return; }
  const card = e.target.closest(".wt"); if (!card) return; const id = card.dataset.id, w = wants().find(x => x.id === id); if (!w) return;
  if (e.target.closest(".wt-out")) { const v = wantForm(card); if (v) { await saveWant(id, v.typed, { ...v, out: !w.out }); if (!w.out) toast("Ruled out " + w.name, () => saveWant(id, w.typed, w)); } }
  else if (e.target.closest(".wthd")) { S.openWant = S.openWant === id ? null : id; S.wtEdit = false; document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".wt-edit,.wt-x")) { S.wtEdit = !!e.target.closest(".wt-edit"); document.activeElement?.blur(); renderAll(); }
  else if (e.target.closest(".wt-buy")) { const was = w.bought, v = wantForm(card); if (!v) return;
    await saveWant(id, v.typed, { ...v, bought: was ? null : iso(new Date()) }); if (!was) toast("Bought " + w.name, () => saveWant(id, w.typed, w)); }
  else if (e.target.closest(".wt-del")) {
    const ids = [id, "wantp:" + id.slice(5)], gone = S.docs.filter(d => ids.includes(d.id));
    S.openWant = null; document.activeElement?.blur(); S.docs = S.docs.filter(d => !ids.includes(d.id)); renderAll();
    await run(sb.from("docs").delete().in("id", ids));
    toast("Deleted " + w.name, () => run(sb.from("docs").upsert(gone.map(({ id, title, body }) => ({ id, title, body })))).then(loadAll));
  }
});
root.addEventListener("submit", e => {
  if (e.target.matches(".wtf")) { e.preventDefault(); addWant(place, e.target); return; }
  const card = e.target.closest(".wt"), w = card && wants().find(x => x.id === card.dataset.id); if (!w) return;
  e.preventDefault(); const v = wantForm(card); if (v) saveWant(w.id, v.typed, v);
});
}
$("towant").addEventListener("click", () => showWants($("towant").dataset.p));

// Suggested jobs: [title, repeats, days after you get the keys]. The first week ones happen once.
const FIRSTWEEK = [
  ["Photograph every room and the meter readings","",0],["Rekey or change the locks","",1],["Find and tag the water, gas and power shutoffs","",1],
  ["Change the garage and gate codes","",2],["Test every smoke and CO alarm","",2],["Set the water heater to 120°F","",3],
  ["Check for leaks under every sink","",3],["Label the breakers in the electrical panel","",7]
];
const YEARLY = [
  ["Test smoke and CO alarms","semiannual",30],["Change the furnace or heat pump filter","quarterly",45],["Clean the range hood filter","quarterly",60],
  ["Check fire extinguishers","yearly",75],["Clean the dryer vent and duct","yearly",90],["Test the sump pump","semiannual",105],
  ["Clean gutters and downspouts","semiannual",120],["Flush the water heater","yearly",150],["Service the heating and cooling","yearly",180],
  ["Check caulk and grout in the kitchen and baths","yearly",210],["Look over the roof and flashing","yearly",240],["Clean the refrigerator coils","yearly",270],
  ["Refresh the emergency kit and stored water","yearly",300],["Book a termite and pest check","yearly",330]
];
// Dates count from the day you get the keys: a big date with "closing" or "move" in its name that is still to come, or today.
function keysDay(){
  const d = [/clos/i, /mov/i].map(re => S.dates.find(x => re.test(x.label) && days(x.date) > 0)).find(Boolean);
  return d ? [d.date, `${d.label} (${fmt(d.date)})`] : [today(), "today"];
}
const upkeep = () => S.tasks.filter(t => t.checklist === UPKEEP);
const upMissing = list => { const have = new Set(upkeep().map(t => t.title.trim().toLowerCase())); return list.filter(([n]) => !have.has(n.toLowerCase())); };
function renderUpkeep(){
  const by = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || a.title.localeCompare(b.title);
  const open = upkeep().filter(t => !t.done).sort(by), done = upkeep().filter(t => t.done).sort((a, b) => String(b.done_at || "").localeCompare(String(a.done_at || "")));
  $("upl").innerHTML = open.length ? open.map(row).join("") : `<li class="empty">No jobs yet. Add your own above, or pick from the lists below.</li>`;
  $("updl").innerHTML = done.slice(0, 50).map(row).join(""); $("updn").textContent = done.length; $("updone").hidden = !done.length;
  const [, from] = keysDay();
  $("upsug").innerHTML = [["first", "First week in the house", "Things to do once, as soon as you have the keys.", FIRSTWEEK], ["year", "Through the year", "Regular jobs, spread out so they don't all land at once.", YEARLY]].map(([id, h, p, list]) => {
    const l = upMissing(list); if (!l.length) return "";
    return `<section class="card upsug" data-s="${id}"><h3>${h}</h3><p class="hint">${p} Tap one to add it, or add them all. Dates count from ${esc(from)}, and you can change any of them.</p>
<div class="pick">${l.map(([n, r]) => `<button type="button" data-n="${esc(n)}">+ ${esc(n)}${r ? ` <small>${esc(RECUR[r].toLowerCase())}</small>` : ""}</button>`).join("")}</div>
<div class="row"><button type="button" class="up-all">Add all ${l.length}</button></div></section>`;
  }).join("");
  fillFiles($("r-upkeep"));
}
async function addUpkeep(list){
  const [base] = keysDay(), rows = upMissing(list).map(([title, recur, n]) => ({ title, checklist:UPKEEP, area:"Home & help", owner:"Both", due:addDays(base, n), recur }));
  if (!rows.length) return;
  const made = await run(sb.from("tasks").insert(rows).select());
  if (Array.isArray(made)) { for (const r of made) if (!S.tasks.some(t => t.id === r.id)) S.tasks.push(r); renderAll(); toast(rows.length === 1 ? `Added for ${fmt(rows[0].due)}` : `Added ${rows.length} jobs`); }
}
$("upsug").addEventListener("click", e => {
  const sec = e.target.closest(".upsug"); if (!sec) return; const list = sec.dataset.s === "first" ? FIRSTWEEK : YEARLY;
  if (e.target.closest(".up-all")) addUpkeep(list);
  else { const b = e.target.closest(".pick button"); if (b) addUpkeep(list.filter(([n]) => n === b.dataset.n)); }
});
$("upr").innerHTML = ropts("");
$("upf").addEventListener("submit", async e => {
  e.preventDefault(); const typed = $("upt").value.trim(); if (!typed) return;
  const q = quick(typed), recur = $("upr").value; $("upt").value = ""; $("upr").value = "";
  // A repeating job needs a date to repeat from.
  await run(sb.from("tasks").insert({ title: q.big ? typed : q.title || typed, checklist:UPKEEP, area:"Home & help", owner: q.owner || "Both", due: q.due || (recur ? today() : null), recur })); loadAll();
});
function renderFile(){
  if (EVERYDAY) return;
  facts.render(); renderThings(); renderUpkeep();
}

// ---------- search everything ----------
// Looks through what's already loaded on this phone, so it only ever finds what the database let this person see
// (surprise gifts and hidden holidays never reach the other person's phone, so they can't turn up here either).
S.sq = "";
const lineHit = (text, ws) => String(text || "").split("\n").map(x => x.replace(/^[#\-*\s]+/, "").trim()).filter(x => x && ws.some(w => x.toLowerCase().includes(w)));
const has = (parts, ws) => { const hay = parts.filter(x => x !== null && x !== undefined).join("\n").toLowerCase(); return ws.every(w => hay.includes(w)); };
const clip = (text, ws, n = 140) => {
  const t = String(text || "").replace(/\s+/g, " ").trim(), lo = t.toLowerCase();
  const at = Math.min(...ws.map(w => lo.indexOf(w)).filter(i => i >= 0), Infinity);
  if (t.length <= n || at === Infinity || at < n - 40) return t.length > n ? t.slice(0, n) + "…" : t;
  const from = Math.max(0, at - 40); return "…" + t.slice(from, from + n) + (from + n < t.length ? "…" : "");
};
function searchAll(q){
  const ws = words(q); if (!ws.length) return [];
  const out = [], add = (sec, list) => { if (list.length) out.push([sec, list]); };
  const tdesc = t => [t.area, t.owner === "Both" ? "Both of you" : t.owner, t.due && (t.done ? "" : days(t.due) < 0 ? "Overdue, " : "Due ") + fmt(t.due), t.done && "Done"].filter(Boolean).join(" · ");
  const tparts = t => [t.title, t.notes, t.area, t.owner, t.checklist, ...atts(t).map(a => a.name || a.url || "")];
  const tsort = (a, b) => (a.done - b.done) || (a.due || "9999").localeCompare(b.due || "9999");
  add("To-dos", S.tasks.filter(t => !t.checklist && has(tparts(t), ws)).sort(tsort).map(t => ({ k:"task", id:t.id, t:t.title, d:tdesc(t), x:t.notes && clip(t.notes, ws), done:t.done })));
  add("Checklists", S.tasks.filter(t => t.checklist && has(tparts(t), ws)).sort(tsort).map(t => ({ k:"task", id:t.id, t:t.title, d:t.checklist + (t.done ? " · Done" : ""), x:t.notes && clip(t.notes, ws), done:t.done })));
  add("Big dates", S.dates.filter(d => has([d.label], ws)).map(d => ({ k:"date", id:d.id, t:d.label, d:fmt(d.date) })));
  add("School closures", closures().filter(d => has([d.title, "no school closed"], ws)).map(d => ({ k:"closed", id:closedSpan(d.body)[0], t:"No school: " + d.title, d:closedText(d) })));
  add("Notes to sort", S.inbox.filter(i => has([i.body], ws)).map(i => ({ k:"inbox", id:i.id, t:clip(i.body, ws, 90), d:"Added " + fmt(i.created_at.slice(0, 10)) })));
  const house = $("renotab").textContent;
  const docHits = [];
  for (const [id, view, name] of [["purchase", "purchase", "Purchase notes"], ["reno-package", "package", "Bid package"]]) {
    const doc = S.docs.find(d => d.id === id); if (!doc) continue;
    const ls = lineHit(doc.body, ws);
    if (has([doc.title, doc.body], ws)) docHits.push({ k:"reno", id:view, t:doc.title || name, d:house + " · " + name, x:clip(ls.find(l => ws.every(w => l.toLowerCase().includes(w))) || ls[0] || "", ws) });
  }
  for (const l of S.links) if (has([l.title, l.grp], ws)) docHits.push({ k:"reno", id:"purchase", t:l.title, d:house + " · Documents · " + (l.grp || "Purchase and offer") });
  add(house + ": notes and documents", docHits);
  add("Delivery plan", PLAN.map(([k, label]) => [k, label, planDoc(k)?.body || ""]).filter(([, label, body]) => body.trim() && has([label, body, "delivery plan"], ws)).map(([k, label, body]) => ({ k:"plan", id:k, t:label, d:"Kids · Baby", x:clip(body, ws) })));
  if (!EVERYDAY) {
    add("Care sheet", CARE.map(([k, label]) => [k, label, care.val(k)]).filter(([, label, body]) => body && has([label, body, "care sheet"], ws)).map(([k, label, body]) => ({ k:"care", id:k, t:label, d:"Kids · " + KIDS[0], x:clip(body, ws) })));
    add("Who has " + KIDS[0], S.docs.filter(d => (d.id.startsWith("kidweek:") || (d.id.startsWith("kidday:") && d.id.slice(7) >= today())) && d.body && has([d.title, d.body], ws)).sort((x, y) => x.id.localeCompare(y.id))
      .map(d => ({ k:"kidplan", id:d.id, t:d.id.startsWith("kidweek:") ? "Usual " + KNAMES[d.id.slice(8) - 1] : kshort(d.id.slice(7)), d:"Kids · " + KIDS[0], x:kline(kidParse(d.body)) })));
    add("House file", [
      ...FACTS.map(([k, label]) => [k, label, facts.val(k)]).filter(([, label, body]) => body && has([label, body], ws)).map(([k, label, body]) => ({ k:"fact", id:k, t:label, d:house + " · Key facts", x:clip(body, ws) })),
      ...things().filter(d => has([d.title, d.body], ws)).map(d => ({ k:"thing", id:d.id, t:d.title, d:house + " · Appliances", x:clip(d.body, ws) }))]);
  }
  if (!EVERYDAY) add("Items to buy", wants().filter(w => has([w.name, w.cat, w.notes, w.link, ...wantStores(w.found).map(s => s.s)], ws)).map(w => { const { best } = wantDeal(w, w.found);
    return { k:"want", id:w.id, t:w.name, d:[wantPlace(w) === "baby" ? "Kids · Baby" : house, w.cat, w.bought ? "Bought" : best && money2(best.p) + " at " + best.s].filter(Boolean).join(" · "), x:w.notes && clip(w.notes, ws) }; }));
  if (EVERYDAY) add("Health details", healthLines().map(([k, label]) => [k, label, healthDoc(k)?.body || ""]).filter(([, label, body]) => body.trim() && has([label, body], ws)).map(([k, label, body]) => ({ k:"health", id:k, t:label, d:"Health", x:clip(body, ws) })));
  add("Contacts", S.contacts.filter(c => has([c.name, c.role, c.grp, c.phone, c.email, c.address, c.notes], ws)).map(c => ({ k:"contact", id:c.id, t:c.name || "New contact", d:[c.role, c.grp, c.phone].filter(Boolean).join(" · "), x:c.notes && clip(c.notes, ws) })));
  add("Renovation purchases", S.buys.filter(b => has([b.item, b.grp, b.room, b.shop, b.order_no, b.notes], ws)).map(b => ({ k:"buy", id:b.id, t:b.item, d:[byLabel(b.status), b.room, b.shop, b.price != null && usd(byTotal(b))].filter(Boolean).join(" · "), x:b.notes && clip(b.notes, ws) })));
  add("Contractors", S.bids.filter(b => has([b.contractor, b.contact, b.notes, b.status], ws)).map(b => ({ k:"bid", id:b.id, t:b.contractor, d:b.status, x:b.notes && clip(b.notes, ws) })));
  const only = /^\s*(box\s*|#)?(\d+)\s*$/i.exec(q);
  add("Boxes", S.boxes.filter(b => only ? b.num === Number(only[2]) : hit(b, ws)).map(b => {
    const its = allItems(b).map(x => x.name), m = its.filter(x => ws.some(w => x.toLowerCase().includes(w)));
    return { k:"box", id:b.id, t:"Box " + b.num + (b.room ? " · " + b.room : ""), d:[b.spot, b.unpacked && "Unpacked"].filter(Boolean).join(" · "), x:(m.length ? m : its).slice(0, 8).join(", ") };
  }));
  const holiday = [];
  for (const o of S.occs) {
    if (has([o.name], ws)) holiday.push({ k:"oc", id:o.id, t:ocIcon(o) + " " + o.name, d:whenText(o) });
    if (o.kind === "family") for (const e of ocEntries(o)) if (has([e.who, e.kind], ws)) holiday.push({ k:"oc", id:o.id, t:(e.kind === "anniversary" ? "💍 " : "🎂 ") + e.who, d:o.name + " · " + fmt(e.next) });
  }
  add("Holidays", holiday);
  add("Gifts", S.gifts.filter(g => has([g.gift, g.person, g.grp, g.shop, g.notes, g.order_no, g.holiday, ...(g.receipts || []).map(r => r.name)], ws))
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0)).map(g => {
      const o = S.occs.find(x => x.id === g.occasion_id);
      return { k:"gift", id:g.id, t:g.gift || "Untitled gift", d:["For " + g.person, (o ? o.name : g.holiday) + (g.year ? " " + g.year : ""), glabel(g.status)].join(" · "), x:g.notes && clip(g.notes, ws) };
    }));
  return out;
}
function renderSearch(){
  const q = S.sq.trim(), ws = words(q), res = searchAll(q), n = res.reduce((s, [, l]) => s + l.length, 0);
  $("sqsum").textContent = !q ? "" : n ? `${n} match${n === 1 ? "" : "es"}` : `Nothing in Home base matches "${q}".`;
  $("sres").innerHTML = !q ? EVERYDAY ? `<p class="hint">Search to-dos, checklists, groceries, notes to sort, big dates, health details, contacts, holidays and gifts.</p>` : `<p class="hint">Search to-dos, checklists, notes to sort, big dates, house notes and documents, the house file, contacts, contractors, renovation purchases, the delivery plan and care sheet, groceries, what's in each box, holidays and gifts.</p>` : res.map(([sec, list]) => `<section class="sgrp"><h3>${esc(sec)} <small>${list.length}</small></h3><ul>${list.slice(0, 25).map(r =>
    `<li><button type="button" class="sr${r.done ? " done" : ""}" data-k="${esc(r.k)}" data-id="${esc(r.id)}"><b>${mark(r.t, ws)}</b>${r.d ? `<span class="srd">${mark(r.d, ws)}</span>` : ""}${r.x ? `<span class="srx">${mark(r.x, ws)}</span>` : ""}</button></li>`).join("")}</ul>${list.length > 25 ? `<p class="hint">and ${list.length - 25} more. Add another word to narrow it down.</p>` : ""}</section>`).join("");
}
function openSearch(){ $("srch").hidden = false; document.body.classList.add("sopen"); $("sq").value = S.sq; renderSearch(); $("sq").focus(); $("sq").select(); }
function closeSearch(){ $("srch").hidden = true; document.body.classList.remove("sopen"); }
const flash = el => { if (!el) return; el.scrollIntoView({ block:"center", inline:"center" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1600); };
const q1 = sel => document.querySelector(sel);
function goTo(k, id){
  closeSearch(); document.activeElement?.blur();
  if (k === "task") {
    const t = S.tasks.find(x => x.id === id); if (!t) return;
    if (t.checklist === GROC) { showView("house"); showHousehold(GROC); renderAll(); flash(q1(`.gr[data-id="${CSS.escape(id)}"]`) || q1(`#grchips [data-id="${CSS.escape(id)}"]`)); return; }
    if (!EVERYDAY && t.checklist === UPKEEP) { showView("reno"); showR("upkeep"); if (t.done) $("updone").open = true; }
    else if (isAddr(t.checklist)) { showView("reno"); showR("address"); }
    else showArea(t.checklist ? listArea(t.checklist) : t.area);
    if (t.checklist) S.openLists.add(t.checklist);
    S.open = id; renderAll(); unfold(taskEl(id)); flash(taskEl(id));
  } else if (k === "date") { showView("board"); scrollTo(0, 0); flash(q1(`.dt [data-id="${CSS.escape(id)}"]`)?.closest(".dt") || q1(`.dt[data-id="${CSS.escape(id)}"]`)); }
  else if (k === "closed") { showView("board"); goDay(id); showCal(true); flash($("cald")); }
  else if (k === "inbox") { showView("inbox"); flash(q1(`.inb[data-id="${CSS.escape(id)}"]`)); }
  else if (k === "reno") { showView("reno"); showR(id); }
  else if (k === "bid") { showView("reno"); showR("bids"); S.openBid = null; renderAll(); flash(q1(`.bid[data-bid="${CSS.escape(id)}"]`)); }
  else if (k === "box") {
    showView("reno"); showR("boxes"); setMode("boxes");
    const b = S.boxes.find(x => x.id === id); if (!b) return;
    S.bxq = ""; $("bxq").value = ""; S.bxroom = "All"; S.jump = null; S.openBox = id;
    if (b.unpacked) $("bxdone").open = true;
    renderBoxes(); flash(q1(`.box[data-id="${CSS.escape(id)}"]`));
  } else if (k === "plan") { showKid("Baby"); showView("kids"); $("kplan").open = true; renderAll(); flash(q1(`.pl[data-k="${CSS.escape(id)}"]`)); }
  else if (k === "care") { showKid(KIDS[0]); showView("kids"); $("kcare").open = true; renderAll(); flash(q1(`#kcarel .pl[data-k="${CSS.escape(id)}"]`)); }
  else if (k === "kidplan") { openPlan(id.startsWith("kidday:") ? id.slice(7) : today()); S.kusual = id.startsWith("kidweek:"); renderPlan(); flash(q1(`#kwl [data-id="${CSS.escape(id)}"]`)); }
  else if (k === "fact") { showView("reno"); showR("facts"); renderAll(); flash(q1(`#hfl .pl[data-k="${CSS.escape(id)}"]`)); }
  else if (k === "thing") { showView("reno"); showR("things"); S.openThing = null; renderAll(); flash(q1(`.th[data-id="${CSS.escape(id)}"]`)); }
  else if (k === "want") { const w = wants().find(x => x.id === id); if (!w) return; showWants(wantPlace(w)); S.openWant = null; renderAll(); unfold(q1(`.wt[data-id="${CSS.escape(id)}"]`)); flash(q1(`.wt[data-id="${CSS.escape(id)}"]`)); }
  else if (k === "health") { showView("health"); $("hlinfo").open = true; renderAll(); flash(q1(`#hlinfol .pl[data-k="${CSS.escape(id)}"]`)); }
  else if (k === "contact") { S.ctq = ""; $("ctq").value = ""; S.ctgrp = "All"; S.openContact = null; showView("contacts"); renderAll(); flash($("contacts").querySelector(`.ct[data-id="${CSS.escape(id)}"]`)); }
  else if (k === "buy") { S.bystat = "All"; S.openBuy = id; showView("reno"); showR("buys"); renderAll(); flash(q1(`.by[data-id="${CSS.escape(id)}"]`)); }
  else if (k === "oc") { showView("gifts"); openOc(id); }
  else if (k === "gift") {
    const g = S.gifts.find(x => x.id === id); if (!g) return;
    showView("gifts");
    if (g.occasion_id && S.occs.some(o => o.id === g.occasion_id)) {
      openOc(g.occasion_id);
      const o = S.occs.find(x => x.id === g.occasion_id);
      if (ocYearly(o) && o.kind !== "family") S.gyear = giftYear(g, o);
      S.gopen = id; renderGifts(); flash(q1(`.gf[data-id="${CSS.escape(id)}"]`));
    }
  }
}
$("sopen").addEventListener("click", openSearch);
$("sclose").addEventListener("click", closeSearch);
$("sq").addEventListener("input", () => { S.sq = $("sq").value; renderSearch(); });
$("sres").addEventListener("click", e => { const b = e.target.closest(".sr"); if (b) goTo(b.dataset.k, b.dataset.id); });
document.addEventListener("keydown", e => {
  if (!$("srch").hidden && e.key === "Escape") { e.preventDefault(); closeSearch(); $("sopen").focus(); return; }
  const typing = e.target.closest && e.target.closest("input,textarea,select,[contenteditable]");
  if (started && $("srch").hidden && ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)))) { e.preventDefault(); openSearch(); }
});

// ---------- backup ----------
// One file with every row this person can see, read straight from the database a page at a time.
// Photos and attached files stay in Supabase; the file lists where each one is.
const BK = [["members",["email"]],["tasks",["id"]],["dates",["id"]],["inbox",["id"]],["docs",["id"]],["links",["id"]],["bids",["id"]],["bid_lines",["bid_id","item"]],
  ["boxes",["id"]],["occasions",["id"]],["gifts",["id"]],["contacts",["id"]],["purchases",["id"]],["ledger",["id"]]];
const BKNEED = new Set(["members","tasks","dates","inbox","docs","links","bids","bid_lines"]);
async function makeBackup(){
  const out = { app:"Home base", made:new Date().toISOString(), by:S.me, note:"Every row this person can see. Surprises hidden from them, photos and attached files are not included.", tables:{}, skipped:[] };
  for (const [t, keys] of BK) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      let q = sb.from(t).select("*"); for (const k of keys) q = q.order(k);
      let r; try { r = await q.range(from, from + 999); } catch (e) { r = { error: e }; }
      if (r.error) { if (BKNEED.has(t) || navigator.onLine === false) throw r.error; out.skipped.push(t); break; }
      rows.push(...r.data); if (r.data.length < 1000) break;
    }
    if (!out.skipped.includes(t)) out.tables[t] = rows;
  }
  return new File([JSON.stringify(out, null, 1)], `home-base-backup-${today()}.json`, { type:"application/json" });
}
async function giveBackup(file){
  const phone = matchMedia("(pointer:coarse)").matches;
  if (phone && navigator.canShare && navigator.canShare({ files:[file] })) await navigator.share({ files:[file], title:"Home base backup" });
  else { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); }
  S.bkFile = null; $("bkp").textContent = "Download a backup";
  try { localStorage.setItem(BACKUP_KEY, today()); } catch {}
  backupHint();
}
function backupHint(){
  let last = ""; try { last = localStorage.getItem(BACKUP_KEY) || ""; } catch {}
  $("bkph").textContent = "Saves everything you can see here as one file, to keep in Files or Drive. Photos and attached files aren't in it." + (last ? ` Last backup from this phone: ${fmt(last)}.` : "");
}
backupHint();
// Phones only open the share menu straight after a tap, so there the file is made first and a second tap saves it.
$("bkp").addEventListener("click", async () => {
  try {
    if (S.bkFile) { await giveBackup(S.bkFile); return; }
    $("bkp").disabled = true; status("Making your backup…");
    const file = await makeBackup(); status("");
    if (matchMedia("(pointer:coarse)").matches) { S.bkFile = file; $("bkp").textContent = "Backup ready. Tap to save it"; }
    else await giveBackup(file);
  } catch (e) {
    if (e && e.name === "AbortError") return;
    console.error(e); status(""); failAt = 0; toast(navigator.onLine === false ? "You're offline. Try the backup again when you have signal." : "The backup didn't finish. Try again.");
  } finally { $("bkp").disabled = false; }
});

showKid(S.kid); showHousehold(S.hh); showR(S.rview);
if (EVERYDAY) {
  for (const b of $("tabs").children) b.hidden = ["reno","kids"].includes(b.dataset.v);
  $("hseg").querySelector('[data-h="Work handoff"]').hidden = true;
  $("dl").placeholder = "e.g. Trip to see family";
  $("obgo").hidden = false;
}
let calOn = ""; try { calOn = localStorage.getItem(CAL_KEY); } catch {}
if (calOn) showCal(true);
// Phones start with the later to-dos folded away; wide screens have room for all three columns.
for (const id of ["f1","f2"]) $(id).open = matchMedia("(min-width:901px)").matches;

// ---------- offline shell ----------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
