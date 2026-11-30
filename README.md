# Family Tree

A simple, mobile-friendly family tree that relatives fill in themselves. Share one link in the family group chat. Each person adds their own profile and picks their connections to people already in the tree from dropdowns.

## What it does

- **Many families, one shared tree:** family names (e.g. "The Agu Family", mom's side, in-laws) all live in one tree, so people from different families can see and link to each other. A person can belong to several families.
- **Family web:** the Tree page shows everyone as a web, colored by family, with marriages linking the families. Pan, pinch-zoom, tap a family to highlight it. A "Generations" view lays the same people out top-down.
- **Extended family on Home:** relatives grouped from closest to furthest (immediate, grandparents, aunts/uncles/nieces/nephews, cousins, in-laws), with names worked out automatically, e.g. "first cousin once removed" or "uncle by marriage".
- **Add many names at once:** paste a list of names, optionally tag a family and link them all (e.g. "all Grandpa's children"). Relatives then claim their own profile.
- **Connections to solve:** relatives recorded as "cousins" (or aunt/uncle, grandparent) without a known link show up as a to-do list and a "?" in the tree. **Connect two relatives** asks how they're related (siblings, aunt/uncle, first/second/third cousins, "once removed"…), reuses ancestors already in the tree and adds dashed "not named yet" placeholders for missing generations. Anyone can name a placeholder or say "it's someone already in the tree". Siblings with no parents yet hang from a dashed "Parents not added yet" circle.
- **Merge duplicates (admin):** fold a duplicate person into another; their links, families and details carry over.
- **Export:** on the Tree page, **⬇ Export** → a picture (PNG) of the whole web with a family colour key, for the group chat or printing, or a spreadsheet (CSV) of everyone with their details, families, parents, spouse, children, siblings and relation to you. The People page also has a **⬇ Spreadsheet** button.
- **Bulk delete (admin):** on the People page, an unlocked admin taps **Select…**, picks people (or "Select all shown" after filtering) and deletes them in one go, after a confirmation listing who goes.
- **Searchable person picker:** type to find anyone when connecting people.

- **Profiles:** name, age, optional birthday (age is then calculated automatically), country and state/region, optional photo, optional short bio
- **Connections by dropdown:** "Aunt Sarah is my *Parent*". Grandparents and siblings are worked out from parent links, so people only add one or two connections each.
- **Duplicate detection:** if a relative already added you, the app suggests "That's me" so you claim that profile instead of creating a second one
- **Full tree:** the whole family laid out by generation, with separate branches and a "Not connected yet" list, so no one gets lost before they're linked. It also has zoom and a "find someone" picker.
- **Tree view** centered on anyone: grandparents, parents, siblings, spouse, children, grandchildren. Tap a person to move to their branch.
- **"How are we related?":** pick two people and see the chain that links them
- **Relatives who can't sign up themselves:** add grandparents who have passed or young children on their behalf
- **People directory** with search and a country filter

## Access, families and the admin

- **One family password** opens the tree. The invite link on the home page has it built in (`?code=...`), so relatives just tap the link. Capital letters don't matter.
- **Which family are you from?** After getting in, each person picks their family from the list, or types their last name to add a new one (e.g. "okeke" becomes "The Okeke Family"). There are no per-family codes.
- **Admin:** the first person to open **Admin** (link at the bottom of every page) sets the admin PIN. The admin can delete people, rename, merge or delete family names, and change the family password. Five wrong PINs lock admin actions for 10 minutes. The PIN is stored hashed.
- The database tables are locked, and every read and write goes through functions that check the password. Photo URLs are public but unguessable.

## Setup (about 10 minutes)

1. **Supabase** (free): create a project at supabase.com. Open **SQL Editor**, paste in all of `supabase/schema.sql`, then click **Run**.
2. **Keys:** in Supabase, open Project Settings → API and copy the Project URL and the `anon` public key.
3. **Deploy on Vercel:** import this GitHub repo and add the environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Leave the other settings at their defaults (Vite is detected automatically).
4. **Open the app.** The first visit asks you to name the tree and choose the family password. Then open **Admin** and set your admin PIN.
5. **Share** the invite link from the home page (`https://your-site/?code=YOUR-PASSWORD`) with the family.

## Running on Replit

1. Import the GitHub repo into Replit (or pull the latest in Replit's Git pane).
2. Click **Run**. It installs packages and starts the app in the Webview.
3. With no keys set it runs in **demo mode**: use the code `demo`.
4. To use the real database, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Tools → Secrets**, then click Run again.
5. **Deploy → Static** publishes it (build: `npm run build`, folder: `dist`).

## Local development

```bash
npm install
npm run dev
```

Without a `.env` file the app runs in **demo mode**: sample data, saved only in your browser. Use the code `demo`. To use your real database, copy `.env.example` to `.env` and fill in the keys.

## Stack

React + TypeScript + Vite, with Supabase (Postgres + Storage) for the database and photos.
