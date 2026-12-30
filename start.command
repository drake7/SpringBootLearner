#!/bin/bash
# Double-click me in Finder, or run ./start.command
cd "$(dirname "$0")" || exit 1
if ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))' 2>/dev/null; then
  echo "This needs Python 3.9 or newer. Install Apple's command line tools with:  xcode-select --install"
  echo "Then open this file again."; read -r -p "Press Return to close."; exit 1
fi
python3 server.py --open || read -r -p "Press Return to close."
