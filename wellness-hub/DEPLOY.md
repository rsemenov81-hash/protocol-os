# Wellness Hub: putting this version live

The hub runs on its own Cloudflare Worker, `wellness-hub`. This folder holds only what the browser loads.
The Worker's code (sign-in, database, AI keys) lives in the Wellness Hub's own project, not in this repository. **Nothing here changes it.**

1. Copy these into the folder the Worker serves its static files from (its `assets.directory` in `wrangler.jsonc` / `wrangler.toml`), replacing the old ones:
   `index.html`, `app.js`, `styles.css`, `visuals.js`, `molecules.js`, `fonts/`, `img/`.
2. Run `npx wrangler deploy` from that project.
3. Open `/#/peds` and `/#/stack` and check that the pictures load.

Copy everything in one go. The Worker answers any missing file with `index.html`, so a forgotten script leaves the page blank.
Leave out `tools/` and this file. When a file changes, raise the `?v=` in `index.html`, `app.js` and `visuals.js` together.

To go back, deploy the previous version from the Worker's **Deployments** tab. No data format changes in either direction: old Own / Planning / Researching labels stay stored on the server and are simply not shown.

## Pictures

Everything in `img/` is ray-traced with Blender from the scripts in `tools/`; there are no stock photos.

| Script | Makes |
|---|---|
| `make-molecules.py` | `molecules.js`: flat structures printed on the pack labels (RDKit) |
| `export-3d.py` | each compound's 3D shape, laid over testosterone's (RDKit) |
| `render-molecules.py` | ball-and-stick models; hCG and hMG as one bead per amino acid |
| `render-packs.py`, `render-shelf.py` | empty vial, bottle, tub, pump and the oak shelf |
| `render-person.py` | the man on the side-effects map. He is computer-generated and does not exist. Built from MakeHuman's mesh, which is not kept here |
| `make-images.py` | the WebP files in `img/` |
