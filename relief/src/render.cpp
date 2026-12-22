#include "relief/render.hpp"
#include "surface.hpp"

#include <ostream>
#include <algorithm>
#include <array>
#include <cmath>
#include <stdexcept>

namespace relief {
namespace {

// Git paths need not be UTF-8. Refuse unrepresentable paths rather than link to
// a different file after the browser has replaced invalid bytes with U+FFFD.
void string_value(std::ostream& out, std::string_view s) {
    constexpr char hex[] = "0123456789abcdef";
    out << '"';
    unsigned remaining = 0, lo = 0x80, hi = 0xbf;
    for (const unsigned char ch : s) {
        if (remaining) {
            if (ch < lo || ch > hi) throw std::runtime_error("Expected a UTF-8 path");
            --remaining;
            lo = 0x80;
            hi = 0xbf;
        } else if (ch >= 0x80) {
            if (ch < 0xc2 || ch > 0xf4) throw std::runtime_error("Expected a UTF-8 path");
            remaining = ch < 0xe0 ? 1 : ch < 0xf0 ? 2 : 3;
            if (ch == 0xe0) lo = 0xa0;
            if (ch == 0xed) hi = 0x9f;
            if (ch == 0xf0) lo = 0x90;
            if (ch == 0xf4) hi = 0x8f;
        }
        if (ch < 0x20) out << "\\u00" << hex[ch >> 4] << hex[ch & 15];
        else {
            if (ch == '"' || ch == '\\') out << '\\';
            out << static_cast<char>(ch);
        }
    }
    if (remaining) throw std::runtime_error("Truncated UTF-8 path");
    out << '"';
}

// A dark survey plate: the ticks along its two front edges align with the
// actual samples. Keep it self-contained so the exported SVG also works alone.
void plate(std::ostream& out, const History& h) {
    out << R"SVG(<defs>
<linearGradient id="plate" x2=".35" y2="1"><stop stop-color="#332922"/><stop offset="1" stop-color="#181819"/></linearGradient>
<linearGradient id="edge"><stop stop-color="#503329"/><stop offset=".3" stop-color="#f9ab73"/><stop offset="1" stop-color="#774332"/></linearGradient>
</defs>
<g stroke-linejoin="round" stroke-width="4">
<path fill="#221c1c" stroke="#654332" d="M64 1380v76l1152 930v-76z"/>
<path fill="#131416" stroke="#694636" d="M1216 2310v76l2720-610v-76z"/>
<path fill="none" stroke="url(#edge)" d="M64 1434l1152 930 2720-610"/>
<path fill="url(#plate)" stroke="url(#edge)" d="M64 1380l2720-610 1152 930-2720 610z"/>
</g>
)SVG";
    for (const bool time : {true, false}) {
        const auto n = time ? h.windows.size() : h.files.size();
        out << "<path fill=\"none\" stroke=\"#906749\" stroke-width=\"3\" opacity=\".53\" d=\"";
        for (std::size_t i = 0; i < n; ++i) {
            const auto t = static_cast<double>(i + margin) / (n + 2 * margin - 1);
            const auto p = time ? project(t, 0) : project(0, t);
            out << 'M' << p.x << ' ' << p.y << (time ? "l1152 930" : "l2720 -610")
                << 'v' << (i % 4 == 0 ? 36 : 17);
        }
        out << "\"/>\n";
    }
}

using Color = std::array<int, 3>;
// Interpolate through a short copper ramp by actual contour level, not screen
// height: a foothill at the back must not be colored like a summit at the front.
std::string pigment(double t, double light) {
    constexpr std::array palette{Color{35, 26, 24}, Color{96, 43, 26}, Color{182, 63, 24},
                                 Color{243, 106, 38}, Color{255, 166, 82}, Color{255, 225, 172}};
    constexpr char digits[] = "0123456789abcdef";
    const double position = std::clamp(t, 0., 1.) * (palette.size() - 1);
    const auto k = std::min(static_cast<std::size_t>(position), palette.size() - 2);
    std::string result = "#";
    for (int c = 0; c != 3; ++c) {
        const double base = std::lerp(double(palette[k][c]), double(palette[k + 1][c]), position - k);
        const auto value = std::clamp(std::lround(base * light), 0L, 255L);
        result += digits[value / 16];
        result += digits[value % 16];
    }
    return result;
}

void draw(std::ostream& out, const Surface& map, const History& h, std::string_view revision) {
    out << "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 " << width << ' ' << height
        << "\" data-revision=\"" << revision << "\">\n"
        << "<title>Source Relief: " << h.commits << " commits, " << h.files.size() << " files</title>\n"
        << "<desc>Commit groups run left to right. File rank runs back to front. "
           "Higher contours mean more changes nearby. Each repository has its own scale.</desc>\n";
    plate(out, h);
    out << "<g fill-rule=\"evenodd\" stroke-linejoin=\"round\">\n";
    for (int i = 0; i < levels; ++i) {
        const double t = double(i + 1) / levels;
        // Reuse each ring for the edge and its cut face. Opaque layers hide
        // the slopes behind them, including disconnected peaks and saddles.
        out << "<defs><path id=\"c" << i << "\" d=\"" << map.contours[i] << "\"/>"
            << "<linearGradient id=\"g" << i << "\" x1=\".1\" y1=\".1\" x2=\".75\" y2=\"1\">"
            << "<stop stop-color=\"" << pigment(t + .09, 1.) << "\"/><stop offset=\"1\" stop-color=\""
            << pigment(t - .12, .9) << "\"/></linearGradient></defs>\n"
            << "<use href=\"#c" << i << "\" y=\"" << std::lround(map.step) << "\" fill=\"" << pigment(t, .38) << "\"/>"
            << "<use href=\"#c" << i << "\" y=\"" << std::lround(map.step / 2) << "\" fill=\"" << pigment(t, .57) << "\"/>"
            << "<use href=\"#c" << i << "\" fill=\"url(#g" << i << ")\" stroke=\"" << pigment(.37 + t * .63, 1.13)
            << "\" stroke-width=\"" << (i % 5 == 4 ? 7 : 4) << "\"/>\n";
    }
    out << "</g>\n</svg>\n";
}

void write_file(std::ostream& out, const File& file, const std::vector<Point>& points) {
    if (file.examples.size() != file.bins.size()) throw std::invalid_argument("Missing commit examples");
    out << "    {\"path\":";
    string_value(out, file.path);
    out << ",\"touches\":" << file.touches << ",\"bins\":[";
    for (std::size_t b = 0; b < file.bins.size(); ++b) out << (b ? "," : "") << file.bins[b];
    out << "],\"examples\":[";
    for (std::size_t b = 0; b < file.examples.size(); ++b) {
        if (b) out << ',';
        if (file.examples[b].empty()) out << "null";
        else string_value(out, file.examples[b]);
    }
    out << "],\"points\":[";
    for (std::size_t i = 0; i < points.size(); ++i) {
        out << (i ? "," : "") << '[' << points[i].x << ',' << points[i].y << ']';
    }
    out << "],\"related\":[";
    for (std::size_t n = 0; n < file.related.size(); ++n) {
        const auto& ref = file.related[n];
        out << (n ? "," : "") << "{\"path\":";
        string_value(out, ref.path);
        out << ",\"together\":" << ref.together << ",\"touches\":" << ref.touches << '}';
    }
    out << "],\"focused\":" << file.focused << ",\"review\":[";
    for (std::size_t n = 0; n < file.review.size(); ++n) {
        const auto& ref = file.review[n];
        out << (n ? "," : "") << "{\"path\":";
        string_value(out, ref.path);
        out << ",\"together\":" << ref.together << ",\"touches\":" << ref.touches << ",\"evidence\":";
        string_value(out, ref.evidence);
        out << '}';
    }
    out << "]}";
}

}  // namespace

void render(const History& h, std::string_view revision, std::ostream& svg, std::ostream& json) {
    if ((revision.size() != 40 && revision.size() != 64) ||
        revision.find_first_not_of("0123456789abcdef") != std::string_view::npos) {
        throw std::invalid_argument("Expected a full, lowercase Git object ID");
    }
    const auto map = build_surface(h);
    draw(svg, map, h, revision);
    json << "{\n  \"version\":2,\n  \"revision\":\"" << revision << "\",\n  \"commits\":" << h.commits
         << ",\n  \"tracked\":" << h.tracked << ",\n  \"earliest\":" << h.earliest << ",\n  \"latest\":" << h.latest
         << ",\n  \"width\":" << width << ",\"height\":" << height << ",\n  \"windows\":[\n";
    for (std::size_t i = 0; i < h.windows.size(); ++i) {
        const auto& window = h.windows[i];
        if (i) json << ",\n";
        json << "    {\"size\":" << window.size << ",\"end\":";
        string_value(json, window.end_revision);
        json << '}';
    }
    json << "\n  ],\n  \"files\":[\n";
    for (std::size_t i = 0; i < h.files.size(); ++i) {
        if (i) json << ",\n";
        write_file(json, h.files[i], map.points.at(i));
    }
    json << "\n  ]\n}\n";
    if (!svg || !json) throw std::runtime_error("Failed to write the map");
}

}  // namespace relief
