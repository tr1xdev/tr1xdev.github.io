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

// Unlike Neighbor, both counts use only focused commits (at most ten paths
// before filtering to the tip tree). Evidence is the last shared commit in order.
struct Suggestion {
    std::string path;
    std::uint32_t together{};
    std::uint32_t touches{};
    std::string evidence;  // Full lowercase object ID.
};

struct File {
    std::string path;
    std::uint32_t touches{};
    std::vector<std::uint32_t> bins;  // Oldest to newest, one count per Window.
    std::vector<Neighbor> related;
    std::uint32_t focused{};
    std::vector<Suggestion> review{};  // Top three by focused Jaccard, at least three shared edits.
    std::vector<std::string> examples{};  // Last touching commit per bin; empty for zero counts.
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

struct ReviewItem {
    std::string anchor;  // A staged path, even if staged for deletion.
    std::uint32_t focused{};
    Suggestion suggestion;
};

struct Checklist {
    std::size_t staged{};
    std::size_t unseen{};  // Staged paths without history in the tip tree.
    std::vector<ReviewItem> items;
};

// Same history inputs as analyze, plus `git diff --cached --no-renames --name-only -z`.
// Consider every staged path, not just mapped rows. Keep the strongest match per
// unstaged path and return up to eight checks. No staged paths/history is OK.
[[nodiscard]] Checklist review(std::istream& tree, std::istream& log, std::istream& staged);

}  // namespace relief
