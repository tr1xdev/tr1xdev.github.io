# Source Relief

A small, dependency-free C++20 program for finding **files that change together**. It compiles Git history into two ordinary files: an SVG landscape and a JSON report with the numbers behind it. The portfolio uses both. You can use the program on a local repository without running the website or talking to GitHub.

For example, at [Floe `aa16fb9`](https://github.com/floe-app/desktop/tree/aa16fb9e344756cf077fa35561f2f68a1fb5a764) 55 of 230 non-merge commits touched `crates/floe-ui/src/lib.rs`. In 32 of those, `crates/floe-ui/src/design.rs` changed too. That is a useful place to look during review, **not** evidence that either file depends on the other. The numbers refer to paths and all contributors, not one person's output.

## Make a map

From the root of this repository with CMake 3.20+, a C++20 compiler, Git and Node 22:

```sh
cmake -S relief -B build/relief -DCMAKE_BUILD_TYPE=Release
cmake --build build/relief --config Release
ctest --test-dir build/relief -C Release --output-on-failure
node relief/capture.mjs /path/to/a/full/checkout build/example HEAD
```

On Windows, the same commands work with Visual Studio's multi-configuration generator. `capture.mjs` selects `.exe` automatically. To use another build directory set `RELIEF_BIN` to the executable path. Input and output paths may contain spaces. The last argument is optional and defaults to `HEAD`.

Open `build/example.svg` in a browser or read `build/example.json`. The adapter never checks out a revision. It resolves the commit once, streams Git's binary output to temporary files, and passes the final output prefix to the native compiler. Local modifications are ignored. Inspect filenames in the JSON before publishing a map of a private project.

**Without Node:** `relief <full-tip-id> <tree-file> <log-file> <output-prefix>` accepts the byte streams below. Use a binary-preserving shell or file API. The output directory must exist. Use the same full commit ID for both commands; a merge at the tip need not appear in the log.

```sh
git ls-tree --full-tree -rz --name-only "$TIP" > tree.nul
git log --no-decorate --no-show-signature --no-notes --no-color --no-ext-diff \
  --no-merges --no-renames --reverse --topo-order --name-only -z \
  --format=%x00%H%x00%ct "$TIP" -- > log.nul
build/relief/bin/relief "$TIP" tree.nul log.nul build/example
```

### Replacing a map

Both entry points finish writing and closing both files in `<prefix>.relief-tmp` before replacing either output. If the JSON rename fails, the writer restores the previous SVG or removes the newly created one. Do not use symlinks for outputs. A second writer cannot reuse the same staging directory.

This is rollback on ordinary errors, **not** a crash-atomic two-file transaction. Readers can observe different generations between renames. After an interruption, check that no writer is running and inspect the staging directory (especially `previous.svg`) before moving it aside and regenerating the pair.

## How to read the output

1. **Identify paths.** Only names present at the requested tip participate. The NUL-delimited reader accepts literal tabs and newlines. A rename starts a new path, and reusing a path joins its previous history. There is no language or generated-file filter. Selected paths must be valid UTF-8 for the web report.
2. **Count.** Include each reachable non-merge commit once in reversed topological order, even a commit touching none of today's paths. Count at most one touch per path per commit. Dates are min/max committer timestamps in Unix seconds. Order is not necessarily chronological when branches diverge.
3. **Rank.** Keep the 16 most frequently touched paths, breaking ties by path bytes. For each, return up to three other tracked paths with the most commits in common. A bulk formatting change counts too. `together` is the intersection count, not a percentage or a causal claim.
4. **Bin.** For `N` commits, split traversal order into `B = min(N, 24)` windows. Zero-based commit `i` belongs to `floor(i * B / N)`. Windows differ in size by at most one commit. Each file's `bins` sum to `touches`. Each window's `end` is a real commit ID, not a promise that the window is a contiguous first-parent range.
5. **Draw.** Horizontal position follows those windows. File rank runs back to front. Smooth the count field with a separable binomial kernel, blend back one fifth of the original signal and trace cubic B-splines as SVG Beziers. The intermediate lines are interpolation, not extra files. The back-to-front fill hides occluded segments. Each map is scaled independently. Use the raw bins to compare files, never the apparent height of two mountains.

The JSON `version` is the interchange contract. Each file's `curve` is one exact SVG `d` string from the drawing; `peak` marks the first window with the maximum raw touch count, matching the inspector. It is a knot on the smoothed curve, not necessarily its highest screen point. Both use the shared `width × height` viewBox. That lets the page highlight a complete profile even where another line obscures it. It does not need a second renderer.

## Implementation and tests

- [`history.cpp`](src/history.cpp) stores both sides of the commit/path incidence relation. With `E` distinct touches, `N` commits and `P` paths, storage is linear in `E + N + P` plus string bytes and the bounded report. Only selected rows expand their incident commits. A change touching 20,000 files does not generate a 20,000² pair table.
- [`surface.cpp`](src/surface.cpp) computes the drawing. [`render.cpp`](src/render.cpp) serializes the matching SVG/JSON pair. [`capture.mjs`](capture.mjs) is just the shell-independent adapter.
- [`tests`](tests) cover renamed and discarded paths, ties, empty commits, unusual path bytes, malformed input, very wide commits, small maps, geometry bounds and repeatable output. Checks remain active in Release. Use `-DRELIEF_SANITIZE=ON` on a GCC/Clang build with ASan and UBSan available.

## Reproduce the checked-in maps

Use full clones of [Floe](https://github.com/floe-app/desktop) and [Aerogram](https://github.com/tr1xdev/aerogram-messenger). The pinned snapshots avoid a network, compiler or Git dependency in the ordinary frontend build. They never claim to be live.

```sh
node relief/capture.mjs ../desktop src/relief/maps/floe aa16fb9e344756cf077fa35561f2f68a1fb5a764
node relief/capture.mjs ../aerogram-messenger src/relief/maps/aero 49ff7fb8641843b0e9ad82066c1c37a0d9fe1fd4
```

To refresh, substitute the desired revisions, review both generated files and update the pins above together. No author names, emails or commit messages are read by the compiler.
