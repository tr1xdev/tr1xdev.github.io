#include "relief/render.hpp"
#include "surface.hpp"

#include <ostream>
#include <span>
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

// Paint from back to front. Each open path is filled down to the straight
// baseline between its two endpoints, hiding earlier ridges without stroking
// that baseline. The resulting SVG needs no masks, filters or client scripts.
void draw(std::ostream& out, std::span<const Curve> curves) {
    out << "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 " << width << ' ' << height << "\">\n";
    out << R"SVG(<title>Source Relief: Git commits touching each file, oldest to newest</title>
<defs>
  <linearGradient id="pen" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="140" y2="2340">
    <stop stop-color="#ffe0a9"/><stop offset=".23" stop-color="#ff9a54"/>
    <stop offset=".56" stop-color="#ff6026"/><stop offset=".85" stop-color="#ee4515"/>
    <stop offset="1" stop-color="#a83618"/>
  </linearGradient>
  <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="150" y2="2100">
    <stop stop-color="#592711"/><stop offset=".5" stop-color="#26160e"/><stop offset="1" stop-color="#130f0d"/>
  </linearGradient>
</defs>
<g fill="url(#ink)" stroke="url(#pen)" stroke-width="6" stroke-linejoin="round">
)SVG";
    for (const auto& curve : curves) out << "<path d=\"" << curve.path << "\"/>\n";
    out << "</g>\n</svg>\n";
}

void write_file(std::ostream& out, const File& file, const Curve& curve) {
    out << "    {\"path\":";
    string_value(out, file.path);
    out << ",\"touches\":" << file.touches << ",\"bins\":[";
    for (std::size_t b = 0; b < file.bins.size(); ++b) out << (b ? "," : "") << file.bins[b];
    out << "],\"related\":[";
    for (std::size_t n = 0; n < file.related.size(); ++n) {
        const auto& ref = file.related[n];
        out << (n ? "," : "") << "{\"path\":";
        string_value(out, ref.path);
        out << ",\"together\":" << ref.together << ",\"touches\":" << ref.touches << '}';
    }
    out << "],\"peak\":[" << curve.peak_x << ',' << curve.peak_y << "],\"curve\":\"" << curve.path << "\"}";
}

}  // namespace

void render(const History& h, std::string_view revision, std::ostream& svg, std::ostream& json) {
    if ((revision.size() != 40 && revision.size() != 64) ||
        revision.find_first_not_of("0123456789abcdef") != std::string_view::npos) {
        throw std::invalid_argument("Expected a full, lowercase Git object ID");
    }
    const auto curves = project(h);
    draw(svg, curves);
    json << "{\n  \"version\":1,\n  \"revision\":\"" << revision << "\",\n  \"commits\":" << h.commits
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
        write_file(json, h.files[i], curves.at((i + border) * steps));
    }
    json << "\n  ]\n}\n";
    if (!svg || !json) throw std::runtime_error("Failed to write the map");
}

}  // namespace relief
