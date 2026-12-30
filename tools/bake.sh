#!/bin/sh
# Rebuilds public/data from the survey files: tools/bake.sh <data dir> <work dir>
set -e
cd "$(dirname "$0")/.."
mkdir -p "$2" public/data
python3 tools/ground.py "$1" "$2"
python3 tools/buildings.py "$1" "$2"
python3 tools/nature.py "$1" "$2" & python3 tools/rocks.py "$1" "$2" & python3 tools/fences.py "$1" "$2" & python3 tools/markers.py "$1" "$2" & python3 tools/places.py "$1" "$2" public/data
wait
python3 tools/tiles.py "$2" public/data
python3 -I tools/roofs.py "$1" public/data
python3 -I tools/lanes.py "$1" public/data
