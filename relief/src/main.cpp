#include "relief/history.hpp"
#include "relief/render.hpp"

#include <exception>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>

int main(int argc, char* argv[]) {
    if (argc != 5) {
        std::cerr << "Usage: relief <revision> <tree.nul> <log.nul> <output-prefix>\n";
        return 2;
    }
    try {
        // Binary mode matters on Windows: CR, LF and 0x1a are valid filename bytes.
        std::ifstream tree(argv[2], std::ios::binary), log(argv[3], std::ios::binary);
        if (!tree || !log) throw std::runtime_error("Could not open Git input files");
        const auto history = relief::analyze(tree, log);
        const std::string prefix = argv[4];
        std::ofstream svg(prefix + ".svg", std::ios::binary), json(prefix + ".json", std::ios::binary);
        if (!svg || !json) throw std::runtime_error("Could not create output files");
        relief::render(history, argv[1], svg, json);
        svg.close();
        json.close();
        if (!svg || !json) throw std::runtime_error("Could not finish writing the map");
        std::cout << history.commits << " non-merge commits, " << history.tracked << " tracked paths, "
                  << history.files.size() << " ridges.\n";
    } catch (const std::exception& error) {
        std::cerr << "relief: " << error.what() << '\n';
        return 1;
    }
}
