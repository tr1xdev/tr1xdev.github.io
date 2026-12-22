#include "surface.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <span>
#include <stdexcept>

namespace relief {
namespace {

using Row = std::vector<double>;
using Grid = std::vector<Row>;

// The terrain is a visual summary, not the source of the displayed counts. A
// separable binomial filter gives related bursts a shared silhouette. Preserve
// some of the original field so two short bursts don't blur into one plateau.
// Zero extension is intentional: no activity before or after the sampled log.
Grid smooth(const History& history) {
    constexpr std::array kernel{1, 6, 15, 20, 15, 6, 1};
    constexpr int radius = 3;
    const auto rows = static_cast<int>(history.files.size());
    const auto cols = static_cast<int>(history.windows.size());
    Grid tmp(rows, Row(cols));
    Grid result(rows + 2 * border, Row(cols + 2 * border));
    for (int r = 0; r < rows; ++r) {
        const auto& counts = history.files[r].bins;
        if (counts.size() != history.windows.size()) throw std::invalid_argument("Inconsistent window count");
        for (int c = 0; c < cols; ++c) {
            for (int k = -radius; k <= radius; ++k) {
                if (c + k >= 0 && c + k < cols) {
                    tmp[r][c] += static_cast<double>(counts[c + k]) * kernel[k + radius] / 64;
                }
            }
        }
    }
    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            double blurred = 0;
            for (int k = -radius; k <= radius; ++k) {
                if (r + k >= 0 && r + k < rows) blurred += tmp[r + k][c] * kernel[k + radius] / 64;
            }
            result[r + border][c + border] = (history.files[r].bins[c] + 4 * blurred) / 5;
        }
    }
    return result;
}

// A uniform cubic B-spline is a convex combination of four samples. Unlike a
// general interpolating spline it cannot create negative counts between peaks.
Row slice(const Grid& grid, int index) {
    const double t = static_cast<double>(index % steps) / steps;
    const double u = 1 - t;
    const std::array weights{u * u * u, 4 - 6 * t * t + 3 * t * t * t,
                             4 - 6 * u * u + 3 * u * u * u, t * t * t};
    Row row(grid.front().size());
    for (int k = 0; k < 4; ++k) {
        const auto r = index / steps + k - 1;
        if (r < 0 || r >= static_cast<int>(grid.size())) continue;
        for (std::size_t c = 0; c < row.size(); ++c) row[c] += grid[r][c] * weights[k] / 6;
    }
    return row;
}

// Map a B-spline to cubic Bezier control points. The browser can draw an entire
// row with about 25 segments. It never needs to sample the surface per pixel.
// The x coordinate advances uniformly by one third of a window at each point.
Row bezier(std::span<const double> samples) {
    Row line{0};
    for (std::size_t i = 1; i < samples.size(); ++i) {
        const double a = samples[i - 1], b = samples[i];
        const double c = i + 1 < samples.size() ? samples[i + 1] : 0;
        line.push_back((2 * a + b) / 3);
        line.push_back((a + 2 * b) / 3);
        line.push_back((a + 4 * b + c) / 6);
    }
    return line;
}

// Oblique projection: traversal order runs left to right, file rank toward the
// viewer. The two maps have independent vertical scales, never compare heights
// between repositories. The inspector always uses raw integer counts.
double floor_y(double time, double depth) { return 1448 - 416 * time + 896 * depth; }

Curve trace(std::span<const double> line, double depth, double scale,
            std::span<const std::uint32_t> bins) {
    // Match the inspector's first raw maximum. Perspective and smoothing can
    // put the highest screen point in a window with no changes at all.
    // Each padded column ends at a knot, three Bezier points apart.
    const auto peak = std::max_element(bins.begin(), bins.end());
    const auto anchor = bins.empty() ? line.size() : 3 * (border + static_cast<std::size_t>(peak - bins.begin()));
    Curve curve;
    for (std::size_t i = 0; i < line.size(); ++i) {
        const auto time = static_cast<double>(i) / static_cast<double>(line.size() - 1);
        const auto x = static_cast<int>(std::lround(80 + 3060 * time + 760 * depth));
        const auto y = static_cast<int>(std::lround(floor_y(time, depth) - scale * line[i]));
        if (i == anchor) {
            curve.peak_x = x;
            curve.peak_y = y;
        }
        // SVG 'S' reflects the previous handle, so omit redundant handles.
        if (i > 1 && i % 3 == 1) continue;
        if (i == 0) curve.path += 'M';
        else if (i == 1) curve.path += 'C';
        else if (i == 5) curve.path += 'S';
        else curve.path += ' ';
        curve.path += std::to_string(x) + ' ' + std::to_string(y);
    }
    return curve;
}

}  // namespace

std::vector<Curve> project(const History& history) {
    if (history.files.empty() || history.windows.empty()) throw std::invalid_argument("Empty surface");
    const auto grid = smooth(history);
    const auto last = static_cast<int>(grid.size() - 1) * steps;
    Grid lines;
    lines.reserve(last + 1);
    double scale = 1e9;
    for (int i = 0; i <= last; ++i) {
        const auto& line = lines.emplace_back(bezier(slice(grid, i)));
        // Bound every handle, not just the knots. The entire Bezier lies inside
        // their convex hull, leaving space for the indicator above the summit.
        for (std::size_t j = 0; j < line.size(); ++j) {
            if (line[j] <= 0) continue;
            const auto time = static_cast<double>(j) / static_cast<double>(line.size() - 1);
            const auto depth = static_cast<double>(i) / last;
            scale = std::min(scale, (floor_y(time, depth) - 164) / line[j]);
        }
    }
    std::vector<Curve> curves;
    curves.reserve(lines.size());
    for (int i = 0; i <= last; ++i) {
        const int row = i / steps - border;
        std::span<const std::uint32_t> bins;  // No marker on interpolated or border curves.
        if (i % steps == 0 && row >= 0 && row < static_cast<int>(history.files.size())) {
            bins = history.files[row].bins;
        }
        curves.push_back(trace(lines[i], static_cast<double>(i) / last, scale, bins));
    }
    return curves;
}

}  // namespace relief
