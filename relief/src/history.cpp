#include "relief/history.hpp"

#include <algorithm>
#include <charconv>
#include <istream>
#include <limits>
#include <stdexcept>
#include <string_view>
#include <system_error>
#include <unordered_map>
#include <unordered_set>
#include <utility>

namespace relief {
namespace {

using PathId = std::size_t;
constexpr std::size_t max_width = 10;
constexpr std::uint32_t min_shared = 3;

// Keep both directions of the incidence list, not a table of path pairs. This
// also lets us consume a non-seekable log before we know the window boundaries.
struct Path {
    std::string name;
    std::vector<std::uint32_t> commits;
    std::uint32_t focused{};
    bool staged{};
};

struct Commit {
    std::string revision;
    std::vector<PathId> paths;
    bool focused = true;
};

// EOF is valid between fields, but not in place of a terminating NUL.
bool read_field(std::istream& input, std::string& field) {
    if (!std::getline(input, field, '\0')) {
        if (input.eof() && !input.bad()) return false;
        throw std::runtime_error("Could not read Git output");
    }
    if (input.eof()) throw std::runtime_error("Unterminated Git field");
    return true;
}

std::vector<Path> read_tree(std::istream& tree) {
    std::vector<Path> paths;
    std::string name;
    while (read_field(tree, name)) {
        if (name.empty()) throw std::runtime_error("Empty path in Git tree");
        paths.push_back({std::move(name), {}});
    }
    return paths;
}

std::int64_t read_header(std::istream& log, std::string& revision) {
    if (!read_field(log, revision) || (revision.size() != 40 && revision.size() != 64) ||
        revision.find_first_not_of("0123456789abcdefABCDEF") != std::string::npos) {
        throw std::runtime_error("Invalid Git object ID");
    }
    for (char& c : revision) {
        if (c >= 'A' && c <= 'F') c = static_cast<char>(c - 'A' + 'a');
    }
    std::string time;
    if (!read_field(log, time)) throw std::runtime_error("Missing committer time");
    std::int64_t seconds{};
    const auto end = time.data() + time.size();
    const auto [ptr, error] = std::from_chars(time.data(), end, seconds);
    if (error != std::errc{} || ptr != end) throw std::runtime_error("Invalid committer time");
    return seconds;
}

std::vector<Commit> read_log(std::istream& log, std::vector<Path>& paths, History& history) {
    // The tree is complete, so these views remain valid throughout the scan.
    std::unordered_map<std::string_view, PathId> index;
    index.reserve(paths.size());
    for (PathId id = 0; id < paths.size(); ++id) {
        if (!index.emplace(paths[id].name, id).second) {
            throw std::runtime_error("Duplicate path in Git tree");
        }
    }

    std::vector<Commit> commits;
    std::unordered_set<std::string> changed;
    std::string field;
    bool first_path = false;
    while (read_field(log, field)) {
        // %x00 starts a header, even when the preceding commit had no paths.
        if (field.empty()) {
            if (commits.size() == std::numeric_limits<std::uint32_t>::max()) {
                throw std::runtime_error("Too many commits");
            }
            const auto time = read_header(log, commits.emplace_back().revision);
            if (commits.size() == 1 || time < history.earliest) history.earliest = time;
            if (commits.size() == 1 || time > history.latest) history.latest = time;
            changed.clear();
            first_path = true;
            continue;
        }
        if (commits.empty()) throw std::runtime_error("Expected Git commit header");
        std::string_view name = field;
        if (first_path) {
            // Git inserts exactly one LF before the name list. Any further
            // whitespace, including another LF, belongs to the path itself.
            if (name.front() != '\n' || name.size() == 1) {
                throw std::runtime_error("Invalid Git name list");
            }
            name.remove_prefix(1);
            first_path = false;
        }
        // Measure width before dropping historical paths. Stop remembering
        // names once the commit is too wide, even for a huge import.
        if (commits.back().focused) {
            changed.emplace(name);
            commits.back().focused = changed.size() <= max_width;
        }
        const auto it = index.find(name);
        if (it == index.end()) continue;
        const PathId id = it->second;
        auto& seen = paths[id].commits;
        const auto current = static_cast<std::uint32_t>(commits.size() - 1);
        if (!seen.empty() && seen.back() == current) continue;
        seen.push_back(current);
        commits.back().paths.push_back(id);
    }
    for (const auto& commit : commits) {
        if (commit.focused) {
            for (PathId id : commit.paths) ++paths[id].focused;
        }
    }
    return commits;
}

std::vector<PathId> top(const std::vector<Path>& paths, std::size_t limit, auto score) {
    if (limit == 0) return {};
    std::vector<PathId> ids;
    for (PathId id = 0; id < paths.size(); ++id) {
        if (score(id) != 0) ids.push_back(id);
    }
    limit = std::min(limit, ids.size());
    std::partial_sort(ids.begin(), ids.begin() + limit, ids.end(), [&](PathId a, PathId b) {
        if (score(a) != score(b)) return score(a) > score(b);
        return paths[a].name < paths[b].name;
    });
    ids.resize(limit);
    return ids;
}

struct Match {
    PathId anchor{};
    PathId other{};
    std::uint32_t together{};
    std::uint32_t last{};
};

// One anchor for a map row, or all staged anchors for a single checklist.
// Each focused incidence expands to at most ten paths. Keep only sparse
// counters for the current anchor and one winning match per candidate.
std::vector<Match> rank(const std::vector<Path>& paths, const std::vector<Commit>& commits,
                        const std::vector<PathId>& anchors, std::size_t limit) {
    const auto either = [&](const Match& m) -> std::uint64_t {
        return paths[m.anchor].focused - m.together + paths[m.other].focused;
    };
    const auto better = [&](const Match& a, const Match& b) {
        // Both union and intersection are bounded by the 32-bit commit
        // count, so 64-bit cross products compare Jaccard exactly.
        const auto left = a.together * either(b), right = b.together * either(a);
        if (left != right) return left > right;
        if (a.together != b.together) return a.together > b.together;
        if (a.other != b.other) return paths[a.other].name < paths[b.other].name;
        return paths[a.anchor].name < paths[b.anchor].name;
    };

    std::vector<Match> best(paths.size());
    for (PathId id : anchors) {
        if (paths[id].focused < min_shared) continue;
        std::unordered_map<PathId, Match> counts;
        for (auto i : paths[id].commits) {
            if (!commits[i].focused) continue;
            for (PathId other : commits[i].paths) {
                if (other == id || paths[other].staged) continue;
                auto& match = counts.try_emplace(other, Match{id, other}).first->second;
                ++match.together;
                match.last = i;
            }
        }
        for (const auto& [other, match] : counts) {
            if (match.together < min_shared) continue;
            if (!best[other].together || better(match, best[other])) best[other] = match;
        }
    }
    std::erase_if(best, [](const Match& m) { return !m.together; });
    limit = std::min(limit, best.size());
    std::partial_sort(best.begin(), best.begin() + limit, best.end(), better);
    best.resize(limit);
    return best;
}

Suggestion suggestion(const Match& m, const std::vector<Path>& paths, const std::vector<Commit>& commits) {
    const auto& other = paths[m.other];
    return {other.name, m.together, other.focused, commits[m.last].revision};
}

}  // namespace

History analyze(std::istream& tree, std::istream& log, std::size_t max_files,
                std::size_t max_windows, std::size_t max_neighbors) {
    if (max_windows == 0) throw std::runtime_error("Expected at least one window");
    auto paths = read_tree(tree);

    History history;
    history.tracked = paths.size();
    auto commits = read_log(log, paths, history);
    history.commits = static_cast<std::uint32_t>(commits.size());
    if (std::all_of(paths.begin(), paths.end(), [](const Path& p) { return p.commits.empty(); })) {
        throw std::runtime_error("No commits touching paths in the tip tree");
    }

    const auto count = std::min(max_windows, commits.size());
    history.windows.resize(count);
    // Widen before multiplying: both factors can reach the 32-bit commit limit.
    const auto window_of = [&](std::uint64_t i) {
        return static_cast<std::size_t>(i * count / commits.size());
    };
    for (std::size_t i = 0; i < commits.size(); ++i) {
        auto& window = history.windows[window_of(i)];
        ++window.size;
        window.end_revision = commits[i].revision;
    }

    // Only expand commits for the displayed rows. A bulk change can contribute
    // to every row, but never requires enumerating all pairs of changed paths.
    const auto touches = [&](PathId id) {
        return static_cast<std::uint32_t>(paths[id].commits.size());
    };
    for (PathId id : top(paths, max_files, touches)) {
        File file{paths[id].name, touches(id), std::vector<std::uint32_t>(count), {}};
        file.focused = paths[id].focused;
        file.examples.resize(count);
        std::vector<std::uint32_t> together(paths.size());
        for (auto i : paths[id].commits) {
            const auto bin = window_of(i);
            ++file.bins[bin];
            file.examples[bin] = commits[i].revision;
            if (max_neighbors == 0) continue;
            for (PathId other : commits[i].paths) ++together[other];
        }
        together[id] = 0;
        for (PathId other : top(paths, max_neighbors, [&](PathId p) { return together[p]; })) {
            file.related.push_back({paths[other].name, together[other], touches(other)});
        }
        for (const auto& match : rank(paths, commits, {id}, 3)) {
            file.review.push_back(suggestion(match, paths, commits));
        }
        history.files.push_back(std::move(file));
    }
    return history;
}

Checklist review(std::istream& tree, std::istream& log, std::istream& staged) {
    std::unordered_set<std::string> names;
    std::string name;
    while (read_field(staged, name)) {
        if (name.empty()) throw std::runtime_error("Empty staged path");
        names.insert(std::move(name));
    }
    Checklist result;
    result.staged = result.unseen = names.size();
    if (names.empty()) return result;

    auto paths = read_tree(tree);
    History history;
    const auto commits = read_log(log, paths, history);
    std::vector<PathId> anchors;
    for (PathId id = 0; id < paths.size(); ++id) {
        if (!names.contains(paths[id].name)) continue;
        paths[id].staged = true;
        if (paths[id].commits.empty()) continue;
        --result.unseen;
        anchors.push_back(id);
    }
    for (const auto& match : rank(paths, commits, anchors, 8)) {
        const auto& anchor = paths[match.anchor];
        result.items.push_back({anchor.name, anchor.focused, suggestion(match, paths, commits)});
    }
    return result;
}

}  // namespace relief
