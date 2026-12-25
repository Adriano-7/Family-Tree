# Family tree

A family tree the whole family can browse and edit in the browser. Each person is a small portrait; lines join parents to children and partners to each other. Select someone to read their story and see their photos.

**Online at [tree.adrianomachado.pt](https://tree.adrianomachado.pt)**

![The whole tree: 143 people over six generations, with search and family-side filters on the left and the view controls at the bottom](docs/screenshot.png)

## What it does

- **Browse**: drag and zoom around the tree, jump back to your own household, or fit the whole tree on screen.
  Anyone can make the tree start at somebody else (Começar aqui in their panel), in their own browser.
- **Welcome**: a first visit opens with an old family photo (`src/assets/welcome.webp`) and asks who to start at. The ? beside the title brings it back.
- **Search**: find anyone by name or nickname, or by words in their story.
- **Filter**: show one or more sides of the family (each choice has its own address, like `/machado` or `/machado+magalhaes`), only the people within a few steps of the home person (or of whoever's family is on show; their own family and their partner's come first, the in-laws of other relatives count as further away), one person's lineage (ancestors and descendants) or all of their relatives.
- **Kinship**: pick two people and the site says how they are related.
- **Person panel**: dates, birthplace, parents, partners, children, siblings, godparents and godchildren, a story and a photo gallery.
- **Who is where in a photo**: a square on each face with the person's name. Press Identificar in the photo viewer, or Identificar pessoas in the edit form: the faces are found in the browser (MediaPipe, downloaded the first time, about 4 MB) and ask "Quem é?", and a square can be drawn by hand on any face that was missed.
- **Edit in the site**: add and change people and photos without touching a file, shared with the family through a free Supabase database.

## Run it

```
npm install
npm run dev
```

## Work on it

```
npm run check   # types, lint (oxlint), formatting (Prettier) and tests
npm run format  # format everything
npm run build
```

Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (see `.env.example`) the site runs in trial
mode: it starts from the files in `content/`, and changes stay in the browser.

To try things on the real family without touching the shared database, `npm run dev:backup` and
`npm run preview:backup` run the site in trial mode on the newest backup: `backups/people-<date>.json`
(from `npm run backup`) and the photos in `backups/photos-<date>/`, one folder a person.

The code, in layers (each only uses the ones above it):

- `src/lib`: small helpers with no knowledge of families (text folding, slugs).
- `src/data`: the family itself: records, the graph of links, edits, storage.
- `src/scene` and `src/ui`: the sky of stars (three.js) and everything around it (React).
  `scene/layout` places people on the chart, in steps described in its `index.ts`.
- `src/app`: puts it together: loading and saving, what is on show, the address bar.

The tree layout is guarded by a golden-master test (`tests/layout.golden.test.ts`): any change
to where people stand or how lines run shows up as a diff. After an intended change, check the
site, then accept it with `npx vitest run -u`.
