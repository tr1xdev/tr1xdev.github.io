#include "relief/render.hpp"

#ifdef NDEBUG
#undef NDEBUG
#endif
#include <algorithm>
#include <cassert>
#include <cmath>
#include <limits>
#include <sstream>
#include <stdexcept>
#include <utility>

namespace {
const std::string tip(40, 'b');

std::pair<std::string, std::string> render(const relief::History& history) {
    std::ostringstream svg, json;
    relief::render(history, tip, svg, json);
    return {svg.str(), json.str()};
}

void invalid(const relief::History& history) {
    try {
        render(history);
    } catch (const std::exception&) {
        return;
    }
    assert(false && "Invalid input should not produce a new map");
}

void small_map() {
    relief::History h{1, 0, 0, 1, {{1, tip}}, {{"ui/été\t\"<>\\\n.rs", 1, {1}, {}}}};
    const auto first = render(h);
    const auto& [svg, json] = first;
    assert(first == render(h));
    assert(json.find("ui/été\\u0009\\\"<>\\\\\\u000a.rs") != std::string::npos);
    assert(svg.find("ui/") == std::string::npos);
    assert(svg.find("<script") == std::string::npos);
    assert(json.find("\"bins\":[1]") != std::string::npos);
    assert(json.find("\"related\":[]") != std::string::npos);
    h.files[0].bins.clear();
    invalid(h);
    h.files[0].bins.push_back(1);
    for (const auto* path : {"\xff", "\xc1\x80", "\xc3", "\xe0\x9f\x80", "\xed\xa0\x80", "\xf4\x90\x80\x80"}) {
        h.files[0].path = path;
        invalid(h);
    }
    invalid({});
}

void peak_alignment() {
    // One file gives a depth of 1/2. With three bins and four padding
    // columns the knots are 510 units apart, starting at x = 460.
    relief::History h;
    h.windows.resize(3, {1, tip});
    auto& file = h.files.emplace_back();
    file.bins = {1, 0, 1};
    assert(render(h).second.find("\"peak\":[1480,") != std::string::npos);
    file.bins = {0, 0, 1};
    assert(render(h).second.find("\"peak\":[2500,") != std::string::npos);
}

void geometry() {
    // Place impulses at all four extremes and a very large one in the middle.
    // Scaling must keep every control point inside the SVG, even on sparse data.
    relief::History h;
    h.windows.resize(24, {1, tip});
    for (int i = 0; i < 16; ++i) {
        auto& file = h.files.emplace_back();
        file.bins.resize(h.windows.size());
        file.bins.front() = file.bins.back() = 1;
        file.bins[12] = std::numeric_limits<std::uint32_t>::max();
    }
    const auto [svg, json] = render(h);
    std::size_t next = 0;
    int count = 0;
    while ((next = svg.find("<path d=\"", next)) != std::string::npos) {
        next += 9;
        const auto end = svg.find('"', next);
        std::string path = svg.substr(next, end - next);
        if (count >= 10 && count <= 85 && count % 5 == 0) assert(json.find(path) != std::string::npos);
        for (auto& ch : path) if (ch == 'M' || ch == 'C' || ch == 'S') ch = ' ';
        std::istringstream points(path);
        int x, y, last_x = 0, pairs = 0;
        while (points >> x >> y) {
            assert(x > last_x && x < 4000 && y > 0 && y < 2440);
            last_x = x;
            ++pairs;
        }
        assert(points.eof() && pairs == 56);  // M, C and 26 S segments.
        ++count;
    }
    assert(count == 96);
}
}  // namespace

int main() {
    small_map();
    peak_alignment();
    geometry();
}
