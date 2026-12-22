#include "relief/history.hpp"

#ifdef NDEBUG
#undef NDEBUG  // Keep the executable's checks active in release builds too.
#endif
#include <algorithm>
#include <cassert>
#include <sstream>
#include <stdexcept>

namespace {
using namespace std::string_literals;

std::string header(char digit, std::int64_t time) {
    return '\0' + std::string(40, digit) + '\0' + std::to_string(time) + '\0';
}

relief::History run(const std::string& tree, const std::string& log, auto... limits) {
    std::istringstream names(tree), changes(log);
    return relief::analyze(names, changes, limits...);
}

relief::Checklist review(const std::string& tree, const std::string& log, const std::string& staged) {
    std::istringstream names(tree), changes(log), index(staged);
    return relief::review(names, changes, index);
}

void path_bytes() {
    const auto tree = "\xff\0 two words \0a\tb\nc\0\nfirst\0first\0\n\0"s;
    const std::string revision(64, 'a');
    const auto log = '\0' + revision + "\0-1\0\n\nfirst\0a\tb\nc\0 two words \0\n\0\xff\0"s;
    const auto h = run(tree, log);
    assert(h.tracked == 6 && h.files.size() == 5);
    assert(h.earliest == -1 && h.latest == -1);
    assert(h.windows.size() == 1 && h.windows[0].end_revision == revision);
    assert(h.files[0].path == "\n");
    assert(h.files[1].path == "\nfirst");
    assert(h.files[2].path == " two words ");
    assert(h.files[3].path == "a\tb\nc");
    assert(h.files[4].path == "\xff");
}

void rename_and_windows() {
    // With --no-renames the rename lists both names. Neither earlier touches
    // of the old name nor its deletion count as extra touches of the new one.
    const auto log = header('0', 20) + "\nold\0"s + header('1', 90) +
                     header('2', 40) + "\nold\0new\0"s + header('3', 60) + "\nnew\0"s +
                     header('4', 10) + header('5', 30) + "\nnew\0"s +
                     header('6', 70) + "\nnew\0"s + header('7', 60) +
                     header('8', 50) + "\nremoved\0"s + header('9', 40);
    const auto h = run("new\0untouched\0"s, log, 16, 4);
    assert(h.commits == 10 && h.tracked == 2);
    assert(h.earliest == 10 && h.latest == 90);
    assert(h.windows.size() == 4);
    assert(h.windows[0].size == 3 && h.windows[0].end_revision == std::string(40, '2'));
    assert(h.windows[1].size == 2 && h.windows[1].end_revision == std::string(40, '4'));
    assert(h.windows[2].size == 3 && h.windows[2].end_revision == std::string(40, '7'));
    assert(h.windows[3].size == 2 && h.windows[3].end_revision == std::string(40, '9'));
    assert(h.files.size() == 1 && h.files[0].path == "new");
    assert(h.files[0].touches == 4 && h.files[0].related.empty());
    assert((h.files[0].bins == std::vector<std::uint32_t>{1, 1, 2, 0}));
    assert((h.files[0].examples == std::vector<std::string>{
        std::string(40, '2'), std::string(40, '3'), std::string(40, '6'), ""}));
}

void co_changes() {
    const auto tree = "z\0b\0c\0a\0d\0alone\0"s;
    const auto log = header('1', 3) + "\nz\0c\0b\0a\0z\0d\0b\0gone\0"s +
                     header('2', 2) + "\nb\0z\0b\0gone\0"s + header('3', 1) + "\nz\0"s +
                     header('4', 0) + "\nalone\0c\0b\0"s + header('5', 4) + "\nz\0"s;
    const auto h = run(tree, log, 1);
    assert(h.files.size() == 1 && h.files[0].path == "z");
    assert(h.files[0].touches == 4);
    assert((h.files[0].bins == std::vector<std::uint32_t>{1, 1, 1, 0, 1}));
    // All neighbors are outside the displayed set. Rank by support, not by
    // fraction shared or by total touches, even at the cutoff.
    const auto& n = h.files[0].related;
    assert(n.size() == 3);
    assert(n[0].path == "b" && n[0].together == 2 && n[0].touches == 3);
    assert(n[1].path == "a" && n[1].together == 1 && n[1].touches == 1);
    assert(n[2].path == "c" && n[2].together == 1 && n[2].touches == 2);
    const auto limited = run(tree, log, 2, 1, 1);
    assert(limited.files.size() == 2 && limited.files[1].path == "b");
    assert(limited.files[1].related.size() == 1 && limited.files[1].related[0].path == "c");
    const auto solo = run(tree, log, 1, 1, 0);
    assert(solo.files[0].related.empty() && solo.files[0].bins[0] == 4);
}

void focused_review() {
    const auto tree = "x\0weak\0busy\0solid\0e\0d\0c\0"s;
    const auto group = "\nx\0busy\0solid\0e\0d\0c\0"s;
    // Ten distinct names (including four no longer at the tip) still qualify.
    // The final commit with eleven names counts only in the original metrics.
    const std::string sha256(64, 'A');
    const auto log = header('1', 1) + group + "weak\0"s + header('2', 2) + group + "weak\0"s +
                     '\0' + sha256 + "\0-10\0"s + group + "i\0j\0k\0l\0c\0x\0i\0"s +
                     header('4', 4) + "\nx\0solid\0busy\0"s + header('5', 5) + "\nx\0"s +
                     header('6', 6) + "\nx\0"s + header('7', 7) + "\nbusy\0solid\0"s +
                     header('8', 8) + "\nbusy\0solid\0"s + header('9', 9) + "\nbusy\0"s +
                     header('b', 10) + group + "weak\0i\0j\0k\0l\0"s;
    const auto h = run(tree, log, 16, 1);
    const auto it = std::find_if(h.files.begin(), h.files.end(), [](const auto& f) { return f.path == "x"; });
    assert(it != h.files.end() && it->touches == 7 && it->focused == 6);
    assert(it->examples.size() == 1 && it->examples.front() == std::string(40, 'b'));
    assert(it->related.front().path == "busy" && it->related.front().together == 5);
    const auto& r = it->review;
    // solid 4/8 wins the tie with c,d,e at 3/6. busy 4/9 is below all of them.
    assert(r.size() == 3 && r[0].path == "solid" && r[1].path == "c" && r[2].path == "d");
    assert(r[0].together == 4 && r[0].touches == 6 && r[0].evidence == std::string(40, '4'));
    assert(r[1].together == 3 && r[1].touches == 3 && r[1].evidence == std::string(64, 'a'));

    const auto one = review(tree, log, "x\0x\0new\0"s);
    assert(one.staged == 2 && one.unseen == 1 && one.items.size() == 5);  // weak has just two.
    assert(one.items[3].suggestion.path == "e" && one.items[4].suggestion.path == "busy");
    const auto two = review(tree, log, "x\0solid\0"s);
    assert(two.items.size() == 4 && two.items.front().suggestion.path == "busy");
    assert(two.items.front().anchor == "solid" && two.items.front().focused == 6);
    assert(two.items.front().suggestion.together == 6 && two.items.front().suggestion.touches == 7);
    assert(two.items[1].anchor == "solid" && two.items[1].suggestion.path == "c");
    assert(review(tree, log, "").items.empty());
    assert(review(tree, log, tree).items.empty());
    assert(review(tree, log, "new\0"s).unseen == 1);
    assert(review("", "", "new\0"s).unseen == 1);
}

void beyond_map() {
    // A low-frequency staged anchor is outside all sixteen mapped rows.
    std::string hot;
    for (int i = 0; i < 16; ++i) hot += "hot"s + std::to_string(i) + '\0';
    const auto tree = hot + "rare\0test\0"s;
    std::string log;
    for (char c : "1234"s) log += header(c, 0) + '\n' + hot;
    for (char c : "567"s) log += header(c, 0) + "\nrare\0test\0"s;
    const auto h = run(tree, log);
    assert(h.files.size() == 16 && h.files.back().touches == 4);
    const auto checks = review(tree, log, hot + "rare\0"s);
    assert(checks.staged == 17 && checks.unseen == 0 && checks.items.size() == 1);
    assert(checks.items[0].anchor == "rare" && checks.items[0].suggestion.path == "test");
    assert(checks.items[0].suggestion.evidence == std::string(40, '7'));
}

void checklist_limit() {
    const auto names = "z\0i\0h\0g\0f\0e\0d\0c\0b\0a\0"s;
    std::string log;
    for (char c : "123"s) log += header(c, 0) + '\n' + names;
    const auto checks = review(names, log, "z\0"s);
    assert(checks.items.size() == 8 && checks.items[7].suggestion.path == "h");
    // Exclude staged names before applying the limit, even for tied scores.
    const auto rest = review(names, log, "z\0a\0b\0c\0"s);
    assert(rest.items.size() == 6 && rest.items[0].suggestion.path == "d");
    assert(rest.items[5].suggestion.path == "i" && rest.items[5].anchor == "a");
}

void bulk_change() {
    // Reverse order makes selection at both cutoffs independent of input order.
    std::string names;
    for (int i = 20000; i > 0; --i) names += std::to_string(100000 + i) + '\0';
    auto log = header('a', 0) + '\n' + names;
    for (int i = 1; i <= 24; ++i) {
        const auto digits = std::to_string(i);
        log += '\0' + std::string(40 - digits.size(), '0') + digits + '\0' + digits + '\0';
    }
    assert(review(names, log, names).items.empty());
    const auto h = run(names, log);
    assert(h.commits == 25 && h.windows.size() == 24 && h.windows[0].size == 2);
    assert(h.files.size() == 16);
    for (std::size_t i = 0; i < h.files.size(); ++i) {
        const auto& f = h.files[i];
        assert(f.path == std::to_string(100001 + i) && f.touches == 1);
        assert(f.bins.size() == 24 && f.bins[0] == 1);
        assert(f.focused == 0 && f.review.empty());
        assert(f.examples.size() == f.bins.size() && f.examples[0] == std::string(40, 'a'));
        assert(f.related.size() == 3);
        for (std::size_t j = 0; j < 3; ++j) {
            assert(f.related[j].path == std::to_string(100001 + j + (j >= i)));
            assert(f.related[j].together == 1 && f.related[j].touches == 1);
        }
    }
}

void rejects(const std::string& tree, const std::string& log, auto... limits) {
    try {
        run(tree, log, limits...);
    } catch (const std::runtime_error&) {
        return;
    }
    assert(false && "Expected malformed or unusable history to fail");
}

void invalid_inputs() {
    const auto tree = "ok\0"s;
    const auto valid = header('a', 1) + "\nok\0"s;
    rejects("", valid);
    rejects("ok", valid);
    rejects(tree + '\0', valid);
    rejects(tree + tree, valid);
    rejects(tree, "");
    rejects(tree, header('a', 1));
    rejects(tree, header('a', 1) + "\ngone\0"s);
    rejects(tree, valid, 1, 0);
    rejects(tree, "ok\0"s + valid);
    rejects(tree, header('a', 1) + tree);  // Missing LF before the first path.
    rejects(tree, valid + header('b', 2) + "\n\0"s);
    rejects(tree, valid + "unterminated");
    rejects(tree, valid + '\0');
    rejects(tree, valid + "\0abc\0"s + "1\0"s);
    rejects(tree, valid + header('x', 1));
    const auto prefix = valid + '\0' + std::string(40, 'b') + '\0';
    rejects(tree, prefix);
    rejects(tree, prefix + "123");
    rejects(tree, prefix + '\0');
    rejects(tree, prefix + "12junk\0"s);
    rejects(tree, prefix + "9223372036854775808\0"s);
}

}  // namespace

int main() {
    path_bytes();
    rename_and_windows();
    co_changes();
    focused_review();
    beyond_map();
    checklist_limit();
    bulk_change();
    invalid_inputs();
}
