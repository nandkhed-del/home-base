# Home base

A shared family app: to-dos by section, countdown to big dates, screenshots and notes to sort, recurring items and checklists. Works on iPhone and Android from the home screen.

## Setup (about 15 minutes, once)

### 1. Supabase: the shared database (free)
1. Go to supabase.com, sign in with your personal GitHub, and create a new project (any name, pick a region near you, save the database password somewhere safe).
2. Open **SQL Editor > New query**. Paste all of `schema.sql` and click **Run**. (It's structure only, no personal data.)
3. Open a second new query. Paste your private `seed.sql` (sent to you separately, never put it on GitHub). Replace `YOUR-EMAIL@example.com` and `ADITYA-EMAIL@example.com` at the top with your two personal emails. Click **Run**.
4. Open **Authentication > Email Templates > Magic Link**. Add this line to the message body: `Your code: {{ .Token }}` and save. (The app signs in with that code. A code is used instead of a link because on iPhone a link would open Safari, not the home-screen app.)
5. Open **Authentication > Sign In / Providers** and make sure Email is on.
6. Open **Project Settings > API**. Copy the **Project URL** and the **anon public** key into `config.js`.

### 2. GitHub Pages: hosting (free)
1. Create a new repository on your personal GitHub, e.g. `home-base`. It can be private only on a paid GitHub plan; on a free plan Pages needs a public repo. Your data stays private either way, because it lives in Supabase behind the members list, not in the code.
2. Upload every file in this folder (Add file > Upload files), including your edited `config.js`.
3. Go to **Settings > Pages**, set Source to **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
4. After a minute your app is at `https://YOUR-USERNAME.github.io/home-base/`.
5. Back in Supabase, **Authentication > URL Configuration**: set Site URL to that address.

### 3. Put it on your phones
- **iPhone (Safari):** open the address, tap Share, then **Add to Home Screen**.
- **Android (Chrome):** open the address, tap the ⋮ menu, then **Install app** (or Add to Home screen).
- Sign in with your email and the code that arrives.

## Using it
- **No signal:** the app keeps a copy of the last thing it loaded on each phone, so it still opens and shows everything (the delivery plan and contacts included) with no connection. A sand-colored note at the top says when that copy is from. Changes can't be saved until you're back online; the app says so and puts the screen back.
- **Backup:** at the bottom of Today, **Download a backup** saves everything you can see as one file to keep in Files or Drive. On a phone, tap once to make it and again to save it. Photos and attached files aren't in it, and neither is anything hidden from you. **Sign out** is there too.
- **Search:** tap 🔍 at the top (or press / on a computer) to search everything at once: to-dos, checklists, notes to sort, big dates, groceries, items to buy, house notes and documents, the house file, the care sheet, contractors, what's in each box, holidays and gifts. Tap a result to jump to it. Search only looks at what your own phone was allowed to load, so a surprise gift or hidden birthday never shows up for the person it's hidden from.
- **Today:** big dates, then what's due this week and overdue. **Next 30 days** and **Later or no date** fold open below. Every to-do from every section shows here, plus any checklist item that has a due date. Add a to-do with area, who and due date (the boxes appear once you start typing on a phone). If it lands in a list that is folded shut, the app says where it went. The Everyone / Shared / name filter stays as you left it. Or just type it in plain words, like "Inspection Dec 28", "Aditya call lender tomorrow" or "Pay property tax by 4/10": the app pulls out the date, the person and the area, and shows what it understood under the box before you tap Add. Anything you pick yourself in the menus wins. Tap a to-do to edit it. Set "Repeats" and a new one appears when you tick it off, on the next date still to come.
- **Calendar:** on Today, tap **Calendar** to see the month. It shows to-dos on their due dates, when repeating ones come round again, big dates, holidays and birthdays, and days school is closed. Tap a day to see or add to it. The Everyone / Shared / name filter works here too. Each phone remembers whether you left it on List or Calendar.
- **Links and files:** tap 📎 Attach when adding a to-do, or open a to-do to add a link or file. When you tick one off, tap "Add link or file" to attach a receipt or confirmation.
- **Notes to sort:** on Today, **📝 Note** saves what you typed and **📷 Photo** saves a screenshot or picture, to deal with later. The sand-colored strip shows how many are waiting. Open it and tap "Make it a to-do".
- **Sections:** every to-do and checklist has one area, and each area has a page with its to-dos, checklists and people from Contacts. Purchase, Moving and Renovation are in the house tab, Eshaan and Baby are in Kids, and Home, Money and Work are in **Household**. Change a to-do's area to move it. A checklist lives where most of its items are.
- **Groceries** (Household): one shared list. Type what you need and tap Add; commas add several at once ("milk, eggs, bananas"). The list sorts itself by the part of the shop each thing is in. Tick an item when it's in the cart and it moves to **Usual items** below, where one tap puts it back on the list next time. **Edit** lets you take things out of Usual items. When there's something to buy, Today shows a 🛒 line that opens the list. No setup needed.
- **Kids:** split into **Eshaan** and **Baby**. Each shows that child's to-dos (the same ones as on Today) and checklists. Baby also has the **Delivery plan** at the top: who has Eshaan, the backup, who to call and where to go. Tap it to open. In the four weeks before the due date it opens by itself and also shows on Today. Eshaan also has preschools and carers from Contacts.
- **Who has Eshaan** (Kids, under Eshaan): who does drop-off, pick-up, the daytime and the evening, Monday to Friday. Fill in **Usual week** once, then tap a day under **Week by week** to change only that day. **Back to the usual** undoes it. Pick "Someone else…" to type a name such as a grandparent or sitter. Today shows a 🎒 line with the day's plan. On days school is closed, drop-off and pick-up go away, and if nobody is down for the daytime, a ⚠️ line shows on Today from two weeks before. School closures already in the app are used by themselves; for any other day, tick **No school this day**, or untick it if school is open after all. No setup needed.
- **Bag lists** (Kids): lists you pack again and again. Tap **+ School bag**, **+ Diaper bag** or **+ Hospital bag** for a ready-made one, then add or delete things to suit. Tick things off as you pack, and **Start again** unticks everything for next time. Any checklist whose name ends in "bag" or "packing list" gets the **Start again** button, wherever it is.
- **Care sheet** (Kids, under Eshaan): what a sitter or grandparent needs to know, such as the daily routine, food and allergies, medicines, the doctor and who to call. Tap a line to fill it in. **Send the care sheet** opens your phone's share menu so you can text or email it (on a computer it copies it for you to paste). To print it, send it to yourself and print from Mail or Notes. Every line you've filled in is sent, so leave out anything a sitter shouldn't have. No setup needed.
- **Contacts:** tap 📞 at the top from any screen. Tap Call, Text or Email, or tap a name to change it. Contractors on the Bids screen show here too, so there is only one place to update them. Untick **Show in Contacts** on a bid to leave that firm out.
- **House tab:** five sections. **Purchase**, **Moving** and **Renovation** each open on their to-dos: Purchase also has notes and documents, Moving has Boxes and Address updates, and Renovation has Bids, Compare, Package and Purchases. **To buy** is what you're shopping for, with prices. **House file** is the record of the house itself.
- **Items to buy** (house tab, under **To buy**): paste a store link, or type what you want, and tap Add. The next price check fills in the name, a picture, three or four places to buy it and the price at each, cheapest first. The list stays short: tap an item to see its stores, and **Edit** to change it. If a card gives you cash back at a store, tell the assistant: the card then shows the price after cash back and ranks stores by it. Tap a store to open its page. **Sections:** give things that belong together the same section, such as "Garden", and they fold into one line. **Deciding between a few?** Give them the same section, such as "Robot vacuum": they fold into one line with the lowest price. Tap it to see them, cheapest first, and **Compare side by side** lines up their prices and main features. **+ Add an option** adds another, and **Rule out** folds one away and stops its price checks. Under **Edit** you can rename it, add notes, change its section, or set **Tell us at or under $** for the price you're waiting for. An item is marked on sale when the best price is at least 10% under its usual price, or at your price, and Today then shows a 🏷️ line. Baby things have their own list that works the same way, under **Kids > Baby > To buy**; **Edit** moves an item between the two. **Bought it** moves it out of the way and stops the checks. The app can't look up prices by itself: that is done by a scheduled assistant using helper access (below). Without one, items just keep your link and notes. Stores change prices often, so confirm on the store's page. No setup needed.
- **House file** (house tab): three parts, none of which needs setup.
  - **Key facts:** where the water, gas and power shutoffs are, the utilities, insurance, trash day, paint colors and sizes worth knowing. Tap a line to fill it in.
  - **Appliances:** one card for each appliance and system. Tap a suggestion or type a name, then add the model and serial number from its label, when the warranty ends, and a link to the manual or receipt (links must start with https://). The day a warranty ends shows on the Calendar.
  - **Upkeep:** the jobs that keep the house in good shape. **First week in the house** and **Through the year** are ready-made lists: tap a job to add it, or **Add all**. Their dates count from your "Closing" big date (or move date, or today), and you can change any of them. Jobs with a date show on Today, and a repeating one comes back by itself when you tick it off.
- **Address updates** (Moving): the checklist of everyone who needs your new address. Any checklist with "address" in its name shows here instead of with the other checklists.
- **Renovation:** one card per contractor with totals, answers and the line-item inclusions checklist; Compare puts bids side by side; Package shows the bid package.
- **Purchases** (Renovation): the fixtures, tile and appliances you're buying yourselves, with price, link, status and delivery date, and running totals.
- **Boxes** (in the house tab, under Moving): one card per storage box with its number, room, where it's kept, what's inside (one item per line) and photos. Search "baby monitor" to find the box it's in. Print QR labels from the bottom of Boxes (6 per page, fits Avery 5164/8164 label sheets; print at 100%), stick one on each box, and scan it with your phone camera to open that box. Tick "Unpacked" once a box is emptied. To fill a box quickly: tap **Add item photos** and snap each item, then type or tap 🎤 to say its name; or tap **Say items** and list things out loud, saying "next" between them. Photos are shrunk before upload so they fit in Supabase's free storage. **All items** lists everything across every box, A to Z, with photos.
- **Holidays:** one tile per holiday or birthday. Tap **Add a holiday or birthday** to start one, and tick **🔒 Hide from …** to keep the whole thing (and every gift in it) from the other person, e.g. a surprise birthday. Open a tile for its gift list; **Edit or hide this one** changes its name, date or who it is hidden from. Add who a gift is for, the idea and a rough price; tap a gift to fill in status, what you paid, order and tracking numbers, notes and receipts. Tick **🔒 Keep secret from …** and that gift is hidden from that person everywhere in the app: the database never sends it to their phone, so totals and counts leave it out too. It turns on by itself when you add a gift for the other person. Note that whoever owns the Supabase account can still see every gift in Supabase's Table Editor.
- **Friends and family addresses** (Holidays, under the tiles): who you send cards and gifts to. Tap **+ Add an address** to add one, **Copy** to copy the name and address for a label or a shipping form, the address to open it in Maps, or a name to change it. These are the same people as the Family and friends group in Contacts, so a change in one place shows in both. No setup needed.
- **Big dates:** tap "+ Big date" in the green header. Tap a big date to change it, or type "closing date Feb 5" (or "move closing to Feb 5") in the to-do box to move the big date with that name. Undo appears for a few seconds after.
- **Tab name:** the house tab is called "New house" until you tap "Rename this tab" at the bottom of it. The name is saved in your database, not on GitHub.

## Moving an existing install to the new sections
The old "Move" area is now **Purchase** and **Moving**. Nothing needs to be run: to-dos saved as Move show under Moving. To send the house-buying ones to Purchase, change their area in the app, or update them in one go in the SQL Editor.

## Adding Contacts and Purchases to an existing install
In Supabase, open **SQL Editor > New query**, paste the block that starts with `-- Contacts and purchases` at the end of `schema.sql`, and click **Run**. Kids needs no setup.

## Adding Boxes to an existing install
In Supabase, open **SQL Editor > New query**, paste the block that starts with `-- Storage boxes` near the end of `schema.sql`, and click **Run**. Only run that block, not the whole file again.

## Adding holiday tiles (occasions) to an existing install
In Supabase, open **SQL Editor > New query**, paste the block that starts with `-- Holidays, part 2` at the end of `schema.sql`, and click **Run**. It turns each existing holiday into a tile and links its gifts.

## Adding Holidays to an existing install
In Supabase, open **SQL Editor > New query**, paste the block that starts with `-- Holidays` at the end of `schema.sql`, and click **Run**. Only run that block. Then set each person's first name in **Table Editor > members** (the new `name` column), so the app can say "Keep secret from …".

## Adding helper access to an existing install
This lets an assistant, such as a scheduled email sweep, read the app and add or change to-dos, dates, notes, documents, links, bids, boxes, contacts and purchases. It can't delete anything, and can't see gifts, holidays and birthdays, the members list, the old payments log or stored files.

In Supabase, open **SQL Editor > New query**, paste the block that starts with `-- Helper access` at the end of `schema.sql`, and click **Run**. Then make up a long random key and store only its hash: `insert into helper.keys (key_hash) values (encode(sha256(convert_to('YOUR-KEY','UTF8')),'hex'));`. Give the key itself to the assistant and never put it on GitHub. Every change is recorded in `helper.log`. To switch it off, run `delete from helper.keys;`.

## Adding someone else
Someone who signs in without being on the list sees a "Not on the list" page and nothing else.

Add their email to the `members` table in Supabase (Table Editor > members > Insert row).

## A copy for another household
The `everyday` folder is the same app for a second household, such as relatives, at `https://YOUR-USERNAME.github.io/home-base/everyday/`. Its tabs are Today, Household (with the grocery list), Health, Travel and Holidays, plus Contacts. It has its own database, so neither household can see the other's data in the app. Whoever owns the Supabase account can see what is stored in it. It gets every improvement made here, with nothing to copy across.

**Setup questions:** the first time each person opens it, the app asks their name and health details. Whoever goes first is also asked about the pharmacy, insurance, doctors, bills and renewals, people who help at home, birthdays and upcoming trips. Only the name is required, answers save along the way, and **Finish later** picks up at the same place next time. **Setup questions** at the bottom of Today opens them again.

**Health** has a line for each person's medicines and one for their allergies and conditions, plus the pharmacy, insurance and who to call in an emergency. To-dos, checklists and doctors are below.

To set it up:
1. In Supabase, create a second project. In its **SQL Editor**, run `schema.sql`. Leave out the block that starts with `-- Helper access`, but include the next one, `-- Setup questions`. The last block, `-- Emails to to-dos`, is optional.
2. In **Table Editor > members**, add each person's Google email in lower case. Leave `name` empty, because the app asks each of them.
3. In **Authentication > Sign In / Providers**, turn on Google. You can use the same Google client as your own app once you add the new project's callback address to it.
4. In **Authentication > URL Configuration**, set Site URL to the address above.
5. Copy the new project's URL and anon key into `everyday/config.js`.
6. Each person opens the address on their phone, signs in with Google and adds it to their home screen.

### Emails to to-dos (optional)
A small private script in each person's own Gmail can add to-dos to this copy. About once an hour it looks at new mail in the inbox and adds a to-do for appointments, bills, renewals and prescriptions. Starring any other email adds that one too. It follows simple rules, so it misses some and adds a few nobody needs. Delete those and they don't come back.

It can only read mail, not change, send or delete it. Home base gets the sender, the subject, a date and a link that opens the email, and everyone in the household can see those to-dos. Emails that fail Google's check of who sent them are skipped unless you star them, and bills are added as "Check bill" with a reminder to make sure they're real.

1. In Supabase, open **SQL Editor > New query**, paste the block of `schema.sql` that starts with `-- Emails to to-dos`, and click **Run**. Make a long random key for each person and store only its hash: `insert into mail.keys (key_hash, email) values (encode(sha256(convert_to('THEIR-KEY','UTF8')),'hex'), 'their-email');`.
2. Signed in to that person's Google account on a computer, open script.google.com and click **New project**.
3. Open **Project Settings** (the gear) and tick **Show "appsscript.json" manifest file in editor**. Back in the **Editor**, replace what's in `appsscript.json` with `everyday/gmail/appsscript.json`, and what's in `Code.gs` with `everyday/gmail/Code.js`.
4. Fill in the three lines at the top of `Code.gs` and save.
5. Choose **start** at the top and click **Run**. Google asks for permission and warns that the app isn't verified, because it's your own private script. Click **Advanced**, continue, and tick every box.

To turn it off, run **stop** in the script, or run `delete from mail.keys;` in Supabase.

## Tests
`npm test` checks the date reading and repeat logic in `quick.js`, the grocery, care sheet and house file logic, and the email rules in `everyday/gmail/Code.js` (Node 20 or newer, nothing to install). GitHub runs it on every pull request.
