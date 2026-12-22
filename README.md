# tr1xdev.github.io

A backend and systems portfolio with a native C++20 tool for exploring real Git history. It features [Floe](https://github.com/floe-app/desktop), [Aerogram](https://github.com/tr1xdev/aerogram-messenger), [go-shortener](https://github.com/tr1xdev/go-shortener) and [Reactive](https://github.com/tr1xdev/Reactive).

[Website](https://tr1xdev.github.io/) · [C++ tool and data format](relief/README.md)

![Copper relief drawing of Floe's change history](src/relief/maps/floe.svg)

## What the landscape shows

[Source Relief](relief) turns a local Git history into a topographic model. Position along the long edge follows groups of commits. The other axis ranks files by how often they changed. The forty contour levels show **smoothed activity**, not line counts or elapsed time. Select **Explore map** and **Show grid** to inspect each original measurement, including points hidden by a hill. Both repositories are pinned snapshots of non-merge commits by all contributors.

**Changed together** counts all common commits. **Review hints** instead asks which pairs are particularly likely to change together, excluding sweeping edits. For example, in [Floe](src/relief/maps/floe.json) `export/render.rs` and `export/tests.rs` changed together in 15 of the 26 small commits touching either file. [See one such change](https://github.com/floe-app/desktop/commit/73f1714ed9757c11e4ce58e6cf51ed9fc72d3915). A shared edit is a review lead, not proof of a dependency.

The same C++20 analysis can check a **staged patch** in another local repository. After building the native tool below, run `node relief/capture.mjs --review /path/to/full/checkout`. It lists other files to consider and a real `git show` revision per suggestion. It does not modify the index or require the site.

The repository stores the actual maps and application screenshots. To see the desktop, mobile and inspector previews, run `npm run previews` and open `docs/preview-*.png`. The previews and the social card are generated, not tracked.

The native tool emits the vector illustration and its corresponding JSON report **before deployment**. The browser loads the artwork as an image and places the selected sample using coordinates from the report. There is no emulator, continuous render loop, WebGL requirement, API key or C++ toolchain in the frontend build. The same CLI works independently on other repositories. See [the native guide](relief/README.md) for inputs, counts, limitations, algorithms, build commands and reproducible source revisions.

## Run the website

Use Node.js 22.12+ (the CI version is selected in [`.nvmrc`](.nvmrc)) and npm. From the repository root:

```sh
npm ci
npm run dev
npm run build
npm run preview
```

`npm run build` checks TypeScript, builds the React 19 and Tailwind CSS 4 frontend with Vite, and pre-renders the initial page to `dist/index.html`. Only `dist/` needs to be served. The projects, technical notes, contact links and SVG remain available without client JavaScript. The map inspector, clock and command palette are progressively enhanced.

- Use **Ctrl K**, **⌘ K** or **/** to open the command palette. Use the arrows, Enter and Escape. On a phone, select **Commands** in the menu.
- Hover or tap the terrain, choose a file or navigate the grid with the arrow keys. Drag the histogram to change groups. A link like `#map/floe/2` opens the first peak of the second file. `#map/floe/11/8/review` selects file 11, group 8 and review hints. Copy link preserves the selection. Back closes the map after any number of selections.
- **Code by language** uses a local, dated snapshot for the four featured repositories. **Refresh from GitHub** explicitly requests their public language breakdowns, including `floe-app/desktop`. Failed or partial responses never replace the complete snapshot. This does not update the Git history maps.

## Update the content

| Location | Purpose |
| --- | --- |
| [`src/data/profile.ts`](src/data/profile.ts) | Handle, biography, availability, skills, public links and project copy. Set an email or Telegram URL only if you want it public. The Git author address is not read. |
| [`src/github.ts`](src/github.ts) | Dated language totals and the set of repositories to refresh. |
| [`src/relief/`](src/relief) | Map pairs, rendering components and shareable inspector links. Regenerate both files in a pair together. |
| [`public/work/`](public/work) | Optimized product screenshots and [source notices](public/work/NOTICES.txt). |
| [`src/styles/`](src/styles) | Typography, responsive layout, map, dialog and print rules. |
| [`index.html`](index.html) | Canonical URL, title, social metadata and structured person data. Update these when forking. |

The displayed profile comes from local configuration. No Git history is scanned as a side effect of `npm ci`, `npm run dev` or `npm run build`.

## Checks

```sh
npm run check:maps                 # Verify counts, geometry and file pair consistency
npx playwright install chromium    # Once, for browser tests and previews
npm test                           # Map checks, build, Chromium and axe accessibility tests
npm run previews                   # Refresh docs previews and public/og.png
```

To use an existing Chromium installation, set `CHROMIUM_PATH` to its executable instead. The browser suite covers pre-rendered content without JS, keyboard and touch-sized layouts, direct and malformed fragments, map navigation, incomplete API replies and accessibility. The suite intercepts requests to GitHub; no credentials are used.

The independent [C++20 build](relief/README.md) requires CMake 3.20+:

```sh
cmake -S relief -B build/relief -DCMAKE_BUILD_TYPE=Release
cmake --build build/relief --config Release
ctest --test-dir build/relief -C Release --output-on-failure
node relief/capture.mjs . build/self HEAD
node scripts/check-maps.mjs build/self
node relief/capture.mjs --review .    # Read-only, uses the current Git index
```

## CI and GitHub Pages

[One workflow](.github/workflows/ci.yml) runs on pushes, pull requests and manual dispatch. It checks the native compiler on Ubuntu, macOS and Windows, adds a Linux sanitizer build, and exercises the frontend in Chromium. The native integration step reads a full checkout of this repository, not a third-party repository. The web job is separate and uses the checked-in maps.

To publish, set **Settings → Pages → Source → GitHub Actions**. Only a non-PR run on `main` can deploy. The web job renders the social card into `dist/og.png` with Chromium. For a manual deploy outside Actions, use `npm run previews` before publishing `dist/`. The deployment waits for all test jobs and publishes the tested `dist/` artifact directly. Only the deployment job has Pages and identity-token write permissions. Running the project locally does not publish anything.

Geist and Geist Mono are self-hosted through Fontsource. The applications shown in the screenshots remain under their respective licenses.
