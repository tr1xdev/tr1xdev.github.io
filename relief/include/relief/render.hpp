#pragma once

#include "relief/history.hpp"

#include <iosfwd>
#include <string_view>

namespace relief {

// Produce an independent SVG and matching inspection data in one pass. The SVG
// contains no filenames, scripts, external resources or tool-specific metadata.
// File coordinates in the JSON are in the same viewBox as the SVG, not CSS pixels.
void render(const History& history, std::string_view revision, std::ostream& svg, std::ostream& json);

}  // namespace relief
