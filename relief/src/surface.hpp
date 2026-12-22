#pragma once

#include "relief/history.hpp"

#include <string>
#include <vector>

namespace relief {

// Four drawing units per logical pixel keep the paths integer-only without
// quantizing subtle differences between neighboring lines to whole pixels.
inline constexpr int width = 4000;
inline constexpr int height = 2440;
inline constexpr int steps = 5;   // Curves per file interval.
inline constexpr int border = 2;  // Blank rows and columns around the data.

struct Curve {
    std::string path;
    int peak_x{};
    int peak_y{};
};

// Back to front. The first row of data lies two file intervals from the edge.
[[nodiscard]] std::vector<Curve> project(const History& history);

}  // namespace relief
