// Tests for the rules that turn emails into to-dos (everyday/gmail/Code.js). All senders are made up.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { stripHtml, trusted, senderName, findDates, decide, fromStar } = require("../everyday/gmail/Code.js");
const T = "2026-12-28", d = (from, subject, text = "") => decide({ from, subject, text }, T);

test("appointments take the sender, day and time", () => {
  assert.deepEqual(d('"Example Dental" <no-reply@dental.example>', "Appointment reminder", "Hi Alex, your appointment is on Friday, January 9 at 2:30 PM with the dentist."),
    { title: "Appointment: Example Dental, 2:30 PM", area: "Health", due: "2027-01-09" });
  assert.equal(d("Example Clinic <a@clinic.example>", "See you soon", "Your upcoming visit\nWhen: 01/12/2027 9:00 am\nDoctor: Lee").due, "2027-01-12");
  assert.equal(d("Example Clinic <a@clinic.example>", "Appointment cancelled", "Your appointment on January 9 is cancelled."), null);
  assert.equal(d("Example Clinic <a@clinic.example>", "Appointment summary", "Thanks for coming to your appointment on December 20."), null);
});
test("bills use the due date and skip ones already paid", () => {
  const b = d("Example Water <billing@water.example>", "Your bill is ready", "Statement date: December 26, 2026. Amount due: $42.10. Due date: January 15, 2027");
  assert.equal(b.title, "Check bill: Example Water"); assert.equal(b.due, "2027-01-15"); assert.equal(b.area, "Money & admin"); assert.ok(b.both && b.warn);
  assert.equal(d("Example Water <b@water.example>", "Payment received", "Thank you for your payment. Next amount due January 15."), null);
  assert.equal(d("Example Card <b@card.example>", "Your statement is ready", "AutoPay is on. Payment due January 15."), null);
});
test("prescriptions and renewals", () => {
  assert.deepEqual(d("Example Pharmacy <rx@pharm.example>", "Your prescription is ready for pickup"), { title: "Pick up prescription: Example Pharmacy", area: "Health", due: T });
  assert.match(d("Example Pharmacy <rx@pharm.example>", "It's time to refill", "Time to refill your prescription.").title, /^Refill/);
  assert.equal(d("Example DMV <n@dmv.example>", "Registration renewal notice", "Your vehicle registration expires on 03/01/2027.").due, "2027-03-01");
});
test("ordinary mail is left alone", () => {
  for (const [s, t] of [["Lunch on January 9?", "Want to come over?"], ["Your verification code", "123456, payment due"], ["Order confirmation", "Arrives January 4"], ["30% off your next visit", "Book your visit by January 9"], ["Photos from the trip", "See you in May 2"]])
    assert.equal(d("Friend <f@mail.example>", s, t), null, s);
});
test("a starred email always becomes a to-do", () => {
  assert.deepEqual(fromStar({ from: "Friend <f@mail.example>", subject: "Re: Fwd: Lunch plans", text: "Let's meet on January 9 at noon" }, T), { title: "Lunch plans", area: "Home & help", due: "2027-01-09" });
  assert.equal(fromStar({ from: "Friend <f@mail.example>", subject: "", text: "hello" }, T).title, "Email from Friend");
  assert.equal(fromStar({ from: "Friend <f@mail.example>", subject: "Recipe", text: "Flour" }, T).due, null);
});
test("dates, names, sender checks and web pages in emails", () => {
  assert.deepEqual(findDates("Feb 30, 2027 and Dec 27 and 2027-02-14", T).map(x => x.date), ["2027-02-14"]);
  assert.equal(senderName("no-reply@mail.example-bank.com"), "Example-bank");
  assert.equal(senderName('"Example Health via Portal" <x@y.example>'), "Example Health");
  assert.ok(trusted("mx.google.com; dkim=pass; spf=pass; dmarc=pass")); assert.ok(!trusted("mx.google.com; spf=pass; dmarc=fail")); assert.ok(!trusted(""));
  assert.equal(stripHtml("<style>x{}</style><p>Amount&nbsp;due</p><b>Jan 9</b>"), "Amount due\nJan 9");
});
