# Family Tree

A simple, mobile-friendly family tree that relatives fill in themselves. Share one link in the family group chat. Each person adds their own profile and picks their connections to people already in the tree from dropdowns.

## What it does

- **Many families, one shared tree:** family names (e.g. "The Agu Family") all live in one tree, so people from different families can see and link to each other. Built for 20–30 families that marry into each other.
- **Born into / married into:** each person has the family they were born into and any they married into. Children don't need tagging: they take their parents' family (if a mother is marked as married into the father's family, the children belong to the father's family). A husband's or wife's family counts as "married into" automatically.
- **Families map:** the Tree page opens on a map of families. Bubble size = people, lines = marriages between families. Tap a family to see who it's linked to (only that family and its neighbours are coloured, so the colours stay readable with any number of families), then open its tree.
- **One family's tree:** `#/family/<id>` shows just that family by generation. People who came from or married into another family get a badge, and "doors" at the top lead to those families.
- **Everyone / Generations:** the whole web of every person, coloured by family (pan, pinch-zoom, tap a family to highlight it), or the same people laid out top-down.
- **Family badges:** every family has a two-letter badge (AG, UZ…) so colour is never the only clue.
- **Your family, by side (Home):** relatives grouped by which parent's side they're on, brothers' and sisters' families, your husband's/wife's family, and the rest, each with a summary like "2 grandparents · 3 aunts & uncles · 6 cousins".
- **Extended family on Home:** relatives grouped from closest to furthest (immediate, grandparents, aunts/uncles/nieces/nephews, cousins, in-laws), with names worked out automatically, e.g. "first cousin once removed" or "uncle by marriage".
- **Add many names at once:** paste a list of names, optionally tag a family and link them all (e.g. "all Grandpa's children"). Relatives then claim their own profile.
- **Connections to solve:** relatives recorded as "cousins" (or aunt/uncle, grandparent) without a known link show up as a to-do list and a "?" in the tree. **Connect two relatives** asks how they're related (siblings, aunt/uncle, first/second/third cousins, "once removed"…), reuses ancestors already in the tree and adds dashed "not named yet" placeholders for missing generations. Anyone can name a placeholder or say "it's someone already in the tree". Siblings with no parents yet hang from a dashed "Parents not added yet" circle.
- **Merge duplicates (admin):** fold a duplicate person into another; their links, families and details carry over.
- **Export:** on the Tree page, **⬇ Export** → a picture (PNG) of the whole web with a family colour key, for the group chat or printing, or a spreadsheet (CSV) of everyone with their details, born-into and married-into families, parents, spouse, children, siblings and relation to you. The People page also has a **⬇ Spreadsheet** button.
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

## Igbo family terms

Every family term is shown in Igbo with the English in brackets, e.g. **Nne / Nna (Parent)**, **Nwanne (First cousin)**, **Ọgọ (Parent-in-law)**. The app doesn't record who is male or female, so both words are shown where Igbo has separate ones (Nne / Nna, Di / Nwunye). All the Igbo words are in `src/igbo.ts`, so corrections or a preferred dialect word only need changing there.

Page titles are in Igbo too, with the English underneath in brackets. Matching words share a colour (e.g. **Kedu** *ezinụlọ* i si? = **Which** *family* are you from?), and tapping a word highlights its partner. The titles are in `TITLES` in `src/igbo.ts`: wrap paired words as `{1:word}` in both languages.

## Support

Questions about the tree: **sdutristate@gmail.com** (shown at the bottom of every page and on the password screen).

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
