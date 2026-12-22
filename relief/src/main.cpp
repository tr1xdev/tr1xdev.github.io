#include "relief/history.hpp"
#include "relief/render.hpp"

#include <exception>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <system_error>

namespace fs = std::filesystem;

namespace {
// Use a sibling directory so both renames stay on the destination filesystem.
// Creating it also excludes other Relief writers for this prefix. Never reuse
// an existing directory: it may contain a backup from an interrupted run.
struct Staging {
    fs::path dir;
    bool keep = false;

    explicit Staging(fs::path prefix) : dir(prefix += ".relief-tmp") {
        if (!fs::create_directory(dir)) throw std::runtime_error("Output busy; check the .relief-tmp directory");
    }
    Staging(const Staging&) = delete;
    Staging& operator=(const Staging&) = delete;
    ~Staging() {
        std::error_code ec;
        if (!keep) fs::remove_all(dir, ec);
        if (ec) std::cerr << "relief: could not clean up the .relief-tmp directory\n";
    }
};

void publish(const relief::History& history, std::string_view revision, const fs::path& prefix) {
    Staging stage(prefix);
    const auto svg = stage.dir / "new.svg", json = stage.dir / "new.json";
    std::ofstream drawing(svg, std::ios::binary), report(json, std::ios::binary);
    if (!drawing || !report) throw std::runtime_error("Could not create output files");
    relief::render(history, revision, drawing, report);
    drawing.close();
    report.close();
    if (!drawing || !report) throw std::runtime_error("Could not finish writing the map");

    // Each rename replaces one whole file. The pair is not atomic: keep a
    // rollback copy of the first destination until the second rename succeeds.
    auto image = prefix, data = prefix;
    image += ".svg";
    data += ".json";
    const auto backup = stage.dir / "previous.svg";
    const auto status = fs::symlink_status(image);
    const bool replace = fs::exists(status);
    if (replace && !fs::is_regular_file(status)) throw std::runtime_error("Expected a regular SVG file");
    if (fs::is_symlink(fs::symlink_status(data))) throw std::runtime_error("Refusing a JSON symlink");
    if (replace) fs::copy_file(image, backup);
    fs::rename(svg, image);
    try {
        fs::rename(json, data);
    } catch (...) {
        std::error_code ec;
        if (replace) fs::rename(backup, image, ec);
        else fs::remove(image, ec);
        if (ec) {
            stage.keep = true;
            throw std::runtime_error("Rollback failed; inspect the .relief-tmp directory before retrying");
        }
        throw;
    }
}

// Quote arbitrary Git path bytes so even an embedded newline or terminal
// escape cannot create a misleading checklist item. No locale conversion.
std::string quote_path(std::string_view path) {
    constexpr char hex[] = "0123456789abcdef";
    std::string result = "\"";
    for (unsigned char c : path) {
        if (c == '\n') result += "\\n";
        else if (c == '\r') result += "\\r";
        else if (c == '\t') result += "\\t";
        else if (c < 0x20 || c >= 0x7f) {
            result += "\\x";
            result += hex[c >> 4];
            result += hex[c & 15];
        } else {
            if (c == '\\' || c == '"') result += '\\';
            result += static_cast<char>(c);
        }
    }
    return result + '"';
}

void print_review(const relief::Checklist& review) {
    if (!review.staged) {
        std::cout << "Nothing staged.\n";
        return;
    }
    std::cout << "Review checklist: " << review.staged << " staged, " << review.unseen << " without history.\n"
              << "Focused non-merge commits (at most 10 paths); at least 3 shared.\n";
    if (review.items.empty()) std::cout << "No other paths meet the threshold.\n";
    for (const auto& item : review.items) {
        const auto& s = item.suggestion;
        const auto either = item.focused - s.together + s.touches;
        std::cout << "[ ] " << quote_path(s.path) << "\n    with " << quote_path(item.anchor)
                  << " | Jaccard: " << s.together << '/' << either << " (shared/either)\n"
                  << "    git show " << s.evidence << '\n';
    }
}
}  // namespace

// Keep native paths wide on Windows, including the adapter's output prefix.
#ifdef _WIN32
int wmain(int argc, wchar_t* argv[]) {
#else
int main(int argc, char* argv[]) {
#endif
    if (argc != 5) {
        std::cerr << "Usage: relief <revision> <tree.nul> <log.nul> <output-prefix>\n"
                  << "       relief --review <tree.nul> <log.nul> <staged.nul>\n";
        return 2;
    }
    try {
        // Binary mode matters on Windows: CR, LF and 0x1a are valid filename bytes.
        std::ifstream tree(fs::path{argv[2]}, std::ios::binary), log(fs::path{argv[3]}, std::ios::binary);
        if (!tree || !log) throw std::runtime_error("Could not open Git input files");
        if (fs::path{argv[1]} == "--review") {
            std::ifstream staged(fs::path{argv[4]}, std::ios::binary);
            if (!staged) throw std::runtime_error("Could not open staged path file");
            print_review(relief::review(tree, log, staged));
            return 0;
        }
        const auto history = relief::analyze(tree, log);
        publish(history, fs::path{argv[1]}.string(), argv[4]);
        std::cout << history.commits << " non-merge commits, " << history.tracked << " tracked paths, "
                  << history.files.size() << " mapped files.\n";
    } catch (const std::exception& error) {
        std::cerr << "relief: " << error.what() << '\n';
        return 1;
    }
}
