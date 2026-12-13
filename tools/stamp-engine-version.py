#!/usr/bin/env python3
"""Stamp the M_Tube variant version on the prepared vendor core.

prepare-tubehaus-core.py imports the upstream V12 revision and rewrites the file,
so the version cannot be set by hand. This step runs after it and marks the
derived build. All V13 behaviour lives in the adapter, not in the vendor core.
"""
import pathlib, re, sys
p = pathlib.Path(__file__).resolve().parent.parent / "apps" / "m_tube" / "tubehaus-core.js"
s = p.read_text()
if "ENGINE_VERSION = 13" in s:
    sys.exit(0)
s2 = re.sub(r"ENGINE_VERSION\s*=\s*12", "ENGINE_VERSION = 13", s, count=1)
if s2 == s:
    sys.exit("stamp-engine-version: ENGINE_VERSION not found")
p.write_text(s2)
print("stamped ENGINE_VERSION = 13")
