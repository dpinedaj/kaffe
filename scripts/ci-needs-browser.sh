#!/usr/bin/env bash
# Prints browser=false when only docs changed between BASE and HEAD, else browser=true.
# Anything unclear (no base, unknown commit, empty diff) runs the browser tests.
set -euo pipefail
base="${1:-}"
if [ -z "$base" ] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then echo "browser=true"; exit 0; fi
files="$(git diff --name-only --no-renames "$base" HEAD)"
if [ -z "$files" ]; then echo "browser=true"; exit 0; fi
# Docs: Markdown at the repo root, and everything in docs/ and design/.
if grep -qvE '^([^/]+\.md|docs/.*|design/.*)$' <<<"$files"; then echo "browser=true"; else echo "browser=false"; fi
