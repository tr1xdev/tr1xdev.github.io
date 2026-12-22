#include "relief/render.hpp"
#include "../src/surface.hpp"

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
    relief::History h{1, 0, 0, 1, {{1, tip}}, {{"ui/été\t\"<>\\\n.rs", 1, {1}, {}, 1, {}, {tip}}}};
    const auto first = render(h);
    const auto& [svg, json] = first;
    assert(first == render(h));
    assert(json.find("ui/été\\u0009\\\"<>\\\\\\u000a.rs") != std::string::npos);
    assert(svg.find("ui/") == std::string::npos);
    assert(svg.find("<script") == std::string::npos);
    assert(json.find("\"bins\":[1]") != std::string::npos);
    assert(json.find("\"related\":[]") != std::string::npos);
    assert(json.find("\"examples\":[\"" + tip + "\"]") != std::string::npos);
    assert(json.find("\"points\":[[2000,160]]") != std::string::npos);
    assert(svg.find("data-revision=\"" + tip + "\"") != std::string::npos);
    h.files[0].examples.clear();
    invalid(h);
    h.files[0].examples.push_back(tip);
    h.files[0].bins.clear();
    invalid(h);
    h.files[0].bins.push_back(1);
    for (const auto* path : {"\xff", "\xc1\x80", "\xc3", "\xe0\x9f\x80", "\xed\xa0\x80", "\xf4\x90\x80\x80"}) {
        h.files[0].path = path;
        invalid(h);
    }
    invalid({});
}

// Walk the actual compact SVG instructions. Each component must be closed
// (even without the final z) and no segment may run outside the viewBox.
int validate(const std::string& path) {
    std::istringstream stream(path);
    char command;
    int components = 0;
    while (stream >> command) {
        relief::Point p{};
        assert(command == 'M' && stream >> p.x >> p.y >> command && command == 'l');
        const auto start = p;
        int x, y;
        while (stream >> x >> y) {
            p.x += x;
            p.y += y;
            assert(p.x > 0 && p.x < relief::width && p.y > 0 && p.y < relief::height);
        }
        stream.clear();
        assert(stream >> command && command == 'z');
        assert(p == start);
        ++components;
    }
    return components;
}

void geometry() {
    // Four separate islands, a saddle and a central trough. Scaling a whole
    // repository's counts by one factor must not change its cut geometry.
    relief::History h;
    h.windows.resize(24, {1, tip});
    h.files.resize(16);
    for (auto& f : h.files) f.bins.resize(24);
    invalid(h);
    for (auto row : {0, 15}) for (auto col : {0, 23}) h.files[row].bins[col] = 1;
    const auto map = relief::build_surface(h);
    assert(map.contours.size() == relief::levels);
    for (const auto& layer : map.contours) assert(validate(layer) == 4);
    assert(map.points.size() == h.files.size());
    for (std::size_t i = 0; i < h.files.size(); ++i) {
        assert(map.points[i].size() == h.windows.size());
        int last_x = 0;
        for (auto p : map.points[i]) {
            assert(p.x > last_x && p.x < relief::width && p.y > 0 && p.y < relief::height);
            last_x = p.x;
        }
    }
    assert(map.points.front().back().y == 160);
    for (auto& f : h.files) for (auto& b : f.bins) b *= 8;
    assert(relief::build_surface(h).contours == map.contours);

    for (int r = 3; r < 13; ++r) for (int c = 6; c < 18; ++c) {
        if ((r == 3 || r == 12 || c == 6 || c == 17) && (c + r) % 2) {
            h.files[r].bins[c] = std::numeric_limits<std::uint32_t>::max();
        }
    }
    auto complex = relief::build_surface(h);
    for (const auto& layer : complex.contours) assert(validate(layer) > 0);
    assert(validate(complex.contours[1]) > 1);  // The inner ring survived.
}
}  // namespace

int main() {
    small_map();
    geometry();
}
