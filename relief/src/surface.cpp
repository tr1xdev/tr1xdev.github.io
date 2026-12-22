#include "surface.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <limits>
#include <stdexcept>
#include <utility>

namespace relief {

Point project(double time, double rank, double altitude) {
    return {static_cast<int>(std::lround(64 + 2720 * time + 1152 * rank)),
            static_cast<int>(std::lround(1380 - 610 * time + 930 * rank - altitude))};
}

namespace {

using Grid = std::vector<std::vector<double>>;
constexpr int samples = 5;  // Per file / time interval, not per screen pixel.

// Scatter each measurement with a compact, separable kernel. A cubic B-spline
// keeps derivatives continuous. The three taps widen its support to ±3 cells,
// giving nearby bursts a common foothill. Never alter the counts in the report.
double kernel(double x) {
    const auto spline = [](double t) {
        t = std::abs(t);
        if (t >= 2) return 0.;
        if (t >= 1) return (2 - t) * (2 - t) * (2 - t) / 6;
        return (4 - 6 * t * t + 3 * t * t * t) / 6;
    };
    return (spline(x - 1) + 2 * spline(x) + spline(x + 1)) / 4;
}

Grid density(const History& h) {
    const auto extent = [](std::size_t n) { return (n + 2 * margin - 1) * samples + 1; };
    Grid field(extent(h.files.size()), std::vector<double>(extent(h.windows.size())));
    std::array<double, 2 * margin * samples + 1> weights{};
    for (std::size_t i = 0; i < weights.size(); ++i) {
        weights[i] = kernel(static_cast<double>(i) / samples - margin);
    }
    for (std::size_t i = 0; i < h.files.size(); ++i) {
        const auto& bins = h.files[i].bins;
        if (bins.size() != h.windows.size()) throw std::invalid_argument("Inconsistent window count");
        for (std::size_t j = 0; j < bins.size(); ++j) {
            if (!bins[j]) continue;
            for (std::size_t y = 1; y + 1 < weights.size(); ++y) {
                auto& row = field[i * samples + y];
                for (std::size_t x = 1; x + 1 < weights.size(); ++x) {
                    row[j * samples + x] += bins[j] * weights[y] * weights[x];
                }
            }
        }
    }
    return field;
}

// Each lattice edge owns at most one contour vertex. Joining by edge index,
// not floating-point coordinates, also handles a cut through a knot exactly.
struct Vertex {
    Point point{};
    int first = -1, second = -1;
    void add(int id) {
        if (first == -1) first = id;
        else second = id;
    }
};

// Simplify in drawing space, after projection. Keep even small islands but
// drop points within 1.5 / 4000 of the view width of the replacement chord.
void simplify(const std::vector<Point>& ring, int a, int b, std::string& path) {
    const auto p = ring[a], q = ring[b];
    const double u = q.x - p.x, v = q.y - p.y;
    const double length2 = u * u + v * v;
    double worst = 1.5 * 1.5;
    int split = -1;
    for (int i = a + 1; i < b; ++i) {
        const double x = ring[i].x - p.x, y = ring[i].y - p.y;
        const double t = length2 ? std::clamp((x * u + y * v) / length2, 0., 1.) : 0.;
        const double dx = x - t * u, dy = y - t * v;
        if (dx * dx + dy * dy > worst) {
            worst = dx * dx + dy * dy;
            split = i;
        }
    }
    if (split != -1) {
        simplify(ring, a, split, path);
        simplify(ring, split, b, path);
    } else if (p != q) {
        path += ' ';
        path += std::to_string(q.x - p.x);
        path += ' ';
        path += std::to_string(q.y - p.y);
    }
}

std::string rings(std::vector<Vertex>& vertices) {
    std::string path;
    std::vector<Point> ring;
    for (int start = 0; start < static_cast<int>(vertices.size()); ++start) {
        if (vertices[start].first < 0) continue;
        ring.clear();
        int current = start, previous = -1;
        do {
            auto& vertex = vertices[current];
            if (vertex.second < 0 || vertex.first < 0) throw std::logic_error("Open contour");
            ring.push_back(vertex.point);
            const int next = vertex.first == previous ? vertex.second : vertex.first;
            vertex.first = -1;
            previous = current;
            current = next;
        } while (current != start);
        ring.push_back(ring.front());
        std::string offsets;
        simplify(ring, 0, static_cast<int>(ring.size() - 1), offsets);
        if (offsets.empty()) continue;
        path += 'M';
        path += std::to_string(ring[0].x) + ' ' + std::to_string(ring[0].y) + 'l' + offsets + 'z';
    }
    return path;
}

// Marching squares: each cell has zero, two or four crossings. At a saddle,
// pair the edges around each corner opposite in sign to the cell center.
// The kernel vanishes on the perimeter, so all nonzero cuts form closed rings.
std::string contour(const Grid& grid, double cut, double altitude) {
    const int rows = static_cast<int>(grid.size()), cols = static_cast<int>(grid[0].size());
    std::vector<Vertex> vertices(2 * rows * cols);
    auto join = [&](int a, int b) { vertices[a].add(b); vertices[b].add(a); };
    for (int r = 0; r + 1 < rows; ++r) {
        for (int c = 0; c + 1 < cols; ++c) {
            const double a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c], e = grid[r + 1][c + 1];
            const int base = 2 * (r * cols + c);
            std::array<int, 4> edges{};
            int count = 0;
            if ((a >= cut) != (b >= cut)) {
                vertices[base].point = project((c + (cut - a) / (b - a)) / (cols - 1),
                                               double(r) / (rows - 1), altitude);
                edges[count++] = base;
            }
            if ((b >= cut) != (e >= cut)) edges[count++] = base + 3;
            if ((d >= cut) != (e >= cut)) edges[count++] = base + 2 * cols;
            if ((a >= cut) != (d >= cut)) {
                vertices[base + 1].point = project(double(c) / (cols - 1),
                                                   (r + (cut - a) / (d - a)) / (rows - 1), altitude);
                edges[count++] = base + 1;
            }
            if (count == 4) {
                if (((a + b + d + e) / 4 >= cut) != (a >= cut)) std::swap(edges[1], edges[3]);
                join(edges[2], edges[3]);
            }
            if (count) join(edges[0], edges[1]);
        }
    }
    return rings(vertices);
}

}  // namespace

Surface build_surface(const History& h) {
    if (h.files.empty() || h.windows.empty()) throw std::invalid_argument("Empty surface");
    const auto field = density(h);
    const double cols = static_cast<double>(field[0].size() - 1), rows = static_cast<double>(field.size() - 1);
    double peak = 0, scale = std::numeric_limits<double>::max();
    for (std::size_t r = 0; r < field.size(); ++r) {
        for (std::size_t c = 0; c < field[r].size(); ++c) {
            const double value = field[r][c];
            if (value == 0) continue;
            peak = std::max(peak, value);
            scale = std::min(scale, (project(c / cols, r / rows).y - 160) / value);
        }
    }
    if (!peak) throw std::invalid_argument("No changes to plot");

    Surface map;
    map.step = peak * scale / levels;
    for (int i = 1; i <= levels; ++i) {
        map.contours.push_back(contour(field, peak * (i - .5) / levels, i * map.step));
    }
    for (std::size_t i = 0; i < h.files.size(); ++i) {
        auto& points = map.points.emplace_back();
        const auto r = (i + margin) * samples;
        for (std::size_t j = 0; j < h.windows.size(); ++j) {
            const auto c = (j + margin) * samples;
            const double layer = std::round(field[r][c] / peak * levels);
            points.push_back(project(c / cols, r / rows, layer * map.step));
        }
    }
    return map;
}

}  // namespace relief
