#pragma once

#include <cstddef>
#include <cstdint>
#include <iosfwd>
#include <string>
#include <vector>

namespace relief {

// Counts refer to non-merge commits, never to lines, authors or elapsed time.
struct Neighbor {
    std::string path;
    std::uint32_t together{};  // Number of commits touching both paths.
    std::uint32_t touches{};   // Commits touching the neighbor, including shared commits.
};

struct File {
    std::string path;
    std::uint32_t touches{};
    std::vector<std::uint32_t> bins;  // Oldest to newest, one count per Window.
    std::vector<Neighbor> related;
};

struct Window {
    std::uint32_t size{};
    std::string end_revision;  // Full object ID of the last non-merge commit in this window.
};

struct History {
    std::uint32_t commits{};
    std::int64_t earliest{};  // Min/max committer times, UTC Unix seconds, not traversal order.
    std::int64_t latest{};
    std::size_t tracked{};
    std::vector<Window> windows;
    std::vector<File> files;  // Descending by touches, then ascending by path bytes.
};

// Consume binary streams from `git ls-tree -rz --name-only` and
// `git log --reverse --topo-order --no-merges --no-renames --name-only -z --format=%x00%H%x00%ct`.
// Count only paths present at the pinned tip. A rename starts a fresh path history. Return the
// top max_files changed paths; consider all changed, present paths for their neighbors. Windows
// split traversal order into min(commit count, max_windows) groups, sized to within one commit.
// Throws std::runtime_error for malformed input or no usable history.
[[nodiscard]] History analyze(std::istream& tree, std::istream& log, std::size_t max_files = 16,
                              std::size_t max_windows = 24, std::size_t max_neighbors = 3);

}  // namespace relief
