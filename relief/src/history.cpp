#include "relief/history.hpp"

#include <algorithm>
#include <charconv>
#include <istream>
#include <limits>
#include <stdexcept>
#include <string_view>
#include <system_error>
#include <unordered_map>
#include <utility>

namespace relief {
namespace {

using PathId = std::size_t;

// Keep both directions of the incidence list, not a table of path pairs. This
// also lets us consume a non-seekable log before we know the window boundaries.
struct Path {
    std::string name;
    std::vector<std::uint32_t> commits;
};

struct Commit {
    std::string revision;
    std::vector<PathId> paths;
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

std::int64_t read_header(std::istream& log, std::string& revision) {
    if (!read_field(log, revision) || (revision.size() != 40 && revision.size() != 64) ||
        revision.find_first_not_of("0123456789abcdefABCDEF") != std::string::npos) {
        throw std::runtime_error("Invalid Git object ID");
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
        const auto it = index.find(name);
        if (it == index.end()) continue;
        const PathId id = it->second;
        auto& seen = paths[id].commits;
        const auto current = static_cast<std::uint32_t>(commits.size() - 1);
        if (!seen.empty() && seen.back() == current) continue;
        seen.push_back(current);
        commits.back().paths.push_back(id);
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

}  // namespace

History analyze(std::istream& tree, std::istream& log, std::size_t max_files,
                std::size_t max_windows, std::size_t max_neighbors) {
    if (max_windows == 0) throw std::runtime_error("Expected at least one window");
    std::vector<Path> paths;
    std::string name;
    while (read_field(tree, name)) {
        if (name.empty()) throw std::runtime_error("Empty path in Git tree");
        paths.push_back({std::move(name), {}});
    }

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
        window.end_revision = std::move(commits[i].revision);
    }

    // Only expand commits for the displayed rows. A bulk change can contribute
    // to every row, but never requires enumerating all pairs of changed paths.
    const auto touches = [&](PathId id) {
        return static_cast<std::uint32_t>(paths[id].commits.size());
    };
    for (PathId id : top(paths, max_files, touches)) {
        File file{paths[id].name, touches(id), std::vector<std::uint32_t>(count), {}};
        std::vector<std::uint32_t> together(paths.size());
        for (auto i : paths[id].commits) {
            ++file.bins[window_of(i)];
            if (max_neighbors == 0) continue;
            for (PathId other : commits[i].paths) ++together[other];
        }
        together[id] = 0;
        for (PathId other : top(paths, max_neighbors, [&](PathId p) { return together[p]; })) {
            file.related.push_back({paths[other].name, together[other], touches(other)});
        }
        history.files.push_back(std::move(file));
    }
    return history;
}

}  // namespace relief
