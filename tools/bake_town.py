#!/usr/bin/env python3
"""CLI wrapper: python3 tools/bake_town.py --catalog tools/baker/catalog.json"""
import os
import runpy
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "baker"))
runpy.run_path(os.path.join(os.path.dirname(__file__), "baker", "bake.py"), run_name="__main__")
