# Source Relief

A small, dependency-free C++20 program for finding **files that change together**. It can review the paths in a staged patch or compile committed history into an SVG landscape and a JSON report. The portfolio uses both. You can use the program on a local repository without running the website or talking to GitHub.

For example, at [Floe `aa16fb9`](https://github.com/floe-app/desktop/tree/aa16fb9e344756cf077fa35561f2f68a1fb5a764) 55 of 230 non-merge commits touched `crates/floe-ui/src/lib.rs`. In 32 of those, `crates/floe-ui/src/design.rs` changed too. That is a useful place to look during review, **not** evidence that either file depends on the other. The numbers refer to paths and all contributors, not one person's output.

## Build and make a map

From the root of this repository with CMake 3.20+, a C++20 compiler, Git and Node 22:

```sh
cmake -S relief -B build/relief -DCMAKE_BUILD_TYPE=Release
cmake --build build/relief --config Release
ctest --test-dir build/relief -C Release --output-on-failure
node relief/capture.mjs /path/to/a/full/checkout build/example HEAD
```

On Windows, the same commands work with Visual Studio's multi-configuration generator. `capture.mjs` selects `.exe` automatically. To use another build directory set `RELIEF_BIN` to the executable path. Input and output paths may contain spaces. The last argument is optional and defaults to `HEAD`.

Open `build/example.svg` in a browser or read `build/example.json`. The adapter never checks out a revision. It resolves the commit once, streams Git's binary output to temporary files, and passes the final output prefix to the native compiler. Local modifications are ignored. Inspect filenames in the JSON before publishing a map of a private project.

## Review a staged change

After the build above, stage changes as usual in a full repository with a `HEAD` commit. From the portfolio root, point the adapter at that checkout:

```sh
node relief/capture.mjs --review /path/to/full/checkout
```

This is a read-only comparison of the **index against HEAD**. The tool does not inspect file contents, update the index, stage suggestions, or use a network API. It returns up to eight other paths. A new staged name has no history; an already staged companion is excluded. A staged rename is a deletion plus an addition. A clean index prints `Nothing staged.` Unstaged worktree edits are not considered. A suggestion may therefore already exist in your working tree.

- **Filter**: count non-merge commits touching at most 10 distinct paths, including paths that have since disappeared. Require at least three shared commits. This reduces the influence of mass edits but cannot identify all formatting or generated changes.
- **Rank**: compare the intersection and union of these focused commits. In Floe, `export/render.rs` has 19, `export/tests.rs` has 22 and 15 are shared. Their Jaccard score is `15 / (19 + 22 - 15) = 15 / 26`. The number is not a probability. Ties favor more shared edits, then path bytes. If several staged paths suggest the same file, keep its best pair.
- **Verify**: each item prints `git show <revision>` for a shared edit. Run it in the repository being reviewed. At Floe's pinned revision, for example, [73f1714](https://github.com/floe-app/desktop/commit/73f1714ed9757c11e4ce58e6cf51ed9fc72d3915) changed both the GIF renderer and its tests.

The checklist considers **all staged paths**, even those outside the map's top 16. One focused commit expands to at most ten candidates per staged path. The map uses the same ranking for up to three suggestions per row, without staged exclusions.

### Native input format

**Without Node:** `relief <full-tip-id> <tree-file> <log-file> <output-prefix>` accepts the byte streams below. Use a binary-preserving shell or file API. The output directory must exist. Use the same full commit ID for both commands; a merge at the tip need not appear in the log.

```sh
git ls-tree --full-tree -rz --name-only "$TIP" > tree.nul
git log --no-decorate --no-show-signature --no-notes --no-color --no-ext-diff \
  --no-merges --no-renames --no-relative --reverse --topo-order --name-only -z \
  --format=%x00%H%x00%ct "$TIP" -- > log.nul
build/relief/bin/relief "$TIP" tree.nul log.nul build/example

# For a review, use TIP=$(git rev-parse HEAD) for all three inputs.
git diff --cached --no-renames --no-relative --name-only -z "$TIP" -- > staged.nul
build/relief/bin/relief --review tree.nul log.nul staged.nul
```

### Replacing a map

Both entry points finish writing and closing both files in `<prefix>.relief-tmp` before replacing either output. If the JSON rename fails, the writer restores the previous SVG or removes the newly created one. Do not use symlinks for outputs. A second writer cannot reuse the same staging directory.

This is rollback on ordinary errors, **not** a crash-atomic two-file transaction. Readers can observe different generations between renames. After an interruption, check that no writer is running and inspect the staging directory (especially `previous.svg`) before moving it aside and regenerating the pair.

## How to read the output

1. **Identify paths.** Only names present at the requested tip participate. The NUL-delimited reader accepts literal tabs and newlines. A rename starts a new path, and reusing a path joins its previous history. There is no language or generated-file filter. Selected paths must be valid UTF-8 for the web report.
2. **Count.** Include each reachable non-merge commit once in reversed topological order, even a commit touching none of today's paths. Count at most one touch per path per commit. Dates are min/max committer timestamps in Unix seconds. Order is not necessarily chronological when branches diverge.
3. **Rank.** Keep the 16 most frequently touched paths, breaking ties by path bytes. For each, return up to three other tracked paths with the most commits in common. A bulk formatting change counts too. `together` is the intersection count, not a percentage or a causal claim.
4. **Bin.** For `N` commits, split traversal order into `B = min(N, 24)` windows. Zero-based commit `i` belongs to `floor(i * B / N)`. Windows differ in size by at most one commit. Each file's `bins` sum to `touches`. Each window's `end` is a real commit ID, not a promise that the window is a contiguous first-parent range.
5. **Draw.** Group order runs left to right, file rank back to front. Spread each sample with a separable cubic B-spline kernel widened by a three-tap binomial filter. Trace 40 elevation cuts with marching squares. Connect crossings by lattice edge, use the cell center to disambiguate saddles and simplify each closed ring in projected coordinates. Paint the layers from bottom to top. This is a smoothed illustration: adjacent rows are adjacent in rank, not necessarily related files. The two maps have independent height scales.

## JSON version 2

The SVG `data-revision` and `viewBox` must match the report. For each file, `points[i]` is the projected `[x,y]` on the quantized surface for the same group as `bins[i]`. This replaces v1's `curve` and `peak`. The default marker is on the first maximum **raw** count, not necessarily the highest screen point. The inspector connects these samples even if a closer hill obscures them. Use the grid or histogram for exact comparisons.

`examples[i]` is the last commit in traversal order that actually touched the selected path in group `i`, or `null` for zero touches. It can differ from `windows[i].end`. `related` counts raw co-edits. `focused` counts commits passing the 10-path filter for the row. Each `review` entry contains `path`, `together` (intersection), `touches` (focused edits to the other file) and `evidence` (last shared focused revision in traversal order). The union is `focused + touches - together`.

## Implementation and tests

- [`history.cpp`](src/history.cpp) stores both sides of the commit/path incidence relation. With `E` distinct touches, `N` commits and `P` paths, storage is linear in `E + N + P` plus string bytes and the bounded report. Only selected rows expand their incident commits. A change touching 20,000 files does not generate a 20,000² pair table.
- [`surface.cpp`](src/surface.cpp) computes the drawing. [`render.cpp`](src/render.cpp) serializes the matching SVG/JSON pair. [`capture.mjs`](capture.mjs) is just the shell-independent adapter.
- [`tests`](tests) cover renamed and discarded paths, ties, empty commits, unusual path bytes, malformed input, very wide commits, focused scoring, staged exclusions, commit examples, closed contour rings, geometry bounds and repeatable output. Checks remain active in Release. Use `-DRELIEF_SANITIZE=ON` on a GCC/Clang build with ASan and UBSan available.

## Reproduce the checked-in maps

Use full clones of [Floe](https://github.com/floe-app/desktop) and [Aerogram](https://github.com/tr1xdev/aerogram-messenger). The pinned snapshots avoid a network, compiler or Git dependency in the ordinary frontend build. They never claim to be live.

```sh
node relief/capture.mjs ../desktop src/relief/maps/floe aa16fb9e344756cf077fa35561f2f68a1fb5a764
node relief/capture.mjs ../aerogram-messenger src/relief/maps/aero 49ff7fb8641843b0e9ad82066c1c37a0d9fe1fd4
```

To refresh, substitute the desired revisions, review both generated files and update the pins above together. No author names, emails or commit messages are read by the compiler.
