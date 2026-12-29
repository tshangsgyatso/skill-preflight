#!/usr/bin/env bash
# Benign fixture: formats a local changelog file.
set -euo pipefail
FILE="${1:-CHANGELOG.md}"
if [[ ! -f "$FILE" ]]; then
  echo "missing $FILE" >&2
  exit 1
fi
sed -e 's/[[:space:]]*$//' "$FILE"
