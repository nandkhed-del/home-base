# Working on Home base

A phone-first family app: plain HTML, CSS and JavaScript on GitHub Pages, with Supabase for sign-in, data and files. There is no build step and no framework.

## Rules
- **This repository is public.** Never commit names, addresses, emails, phone numbers, permit or account numbers, or anything else personal, including in examples, comments, tests and commit messages. Personal content lives only in the private database or in `seed.sql`, which is git-ignored. Use made-up names in tests.
- **Free services only.** Don't add anything that needs a paid plan.
- **No code from other sites.** Libraries are kept in the repository (`supabase.js`, `qrcode.js`) so the app works with no signal.
- **The database decides who sees what.** Every table has row level security tied to `is_member()`. Hidden gifts and occasions are filtered by the database, never by the page.
- **Never drop or delete data in SQL** without the owner asking for it.

## When you change the app
- Bump the version in three places together: `CACHE` in `sw.js`, and the `?v=` numbers in `index.html`. Add any new file to `SHELL` in `sw.js`.
- `everyday/` is a second household's copy: the same code with its own `config.js` and database, using the "everyday" layout (`EVERYDAY` in `app.js`). After changing `index.html`, run `npm run everyday`. Check both layouts, and remember a new table has to be added to both databases.
- New database tables: add an idempotent block at the end of `schema.sql`, load the table on its own in `loadAll()` so the app still works before the SQL is run, and add it to `CACHED` and `BK` in `app.js` so it is kept for offline use and included in backups.
- Saves go through `run()`, which reports a failure and reloads so the screen never shows something that wasn't saved.
- Pure logic (dates, quick add, repeats) goes in `quick.js` with a test in `tests/`. Run `npm test` before opening a pull request.
- Check the change at phone width (about 390 px) as an installed home-screen app is how it is used. Printing, downloads and the share menu behave differently there.
- Escape everything that goes into HTML with `esc()`, and only link to `https://` addresses.
- Keep `README.md` in step: it is the user guide, written in plain language.
