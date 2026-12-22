#pragma once

#include "relief/history.hpp"

#include <string>
#include <vector>

namespace relief {

inline constexpr int width = 4000;
inline constexpr int height = 2480;
inline constexpr int levels = 40;
inline constexpr int margin = 3;

struct Point {
    int x, y;
    bool operator==(const Point&) const = default;
};

struct Surface {
    // One compound, even-odd SVG path for each cut through the terrain, from
    // the lowest contour up. Points are indexed by raw file rank and window.
    std::vector<std::string> contours;
    std::vector<std::vector<Point>> points;
    double step{};
};

// A common oblique projection for the graticule, elevation cuts and probes.
[[nodiscard]] Point project(double time, double rank, double altitude = 0);
[[nodiscard]] Surface build_surface(const History& history);

}  // namespace relief
