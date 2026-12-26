#!/bin/sh
# Rebuilds public/data from the survey files: tools/bake.sh <data dir> <work dir>
set -e
cd "$(dirname "$0")/.."
mkdir -p "$2" public/data
python3 tools/terrain.py "$1" "$2" & python3 tools/ground.py "$1" "$2" & python3 tools/buildings.py "$1" "$2"
wait
python3 tools/nature.py "$1" "$2" & python3 tools/rocks.py "$1" "$2" & python3 tools/fences.py "$1" "$2"
wait
python3 tools/tiles.py "$2" public/data
