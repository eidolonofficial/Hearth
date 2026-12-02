#!/usr/bin/env bash
# Terminal picker for the user folder or one project. Needs Node 22 or newer. Arguments such as --guards are passed on.
# It runs from the Hearth folder, so give a project as a full path: a dot here means the Hearth folder.
if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "Operator setup needs Node 22 or newer, and it was not found."
  echo "Get it from https://nodejs.org and run this file again."
  echo "Nothing was installed."
  exit 1
fi
cd "$(dirname "$0")/.." && exec node scripts/welcome.mjs "$@"
