#!/usr/bin/env python3
# Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
"""Makes two zips in dist/: one to load yourself and one for the Chrome Web Store."""
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = ROOT / "extension"
DIST = ROOT / "dist"


def pack(target, folder, manifest):
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(SOURCE.rglob("*")):
            name = f.relative_to(SOURCE).as_posix()
            if f.is_file() and name != "manifest.json":
                z.write(f, folder + name)
        z.writestr(folder + "manifest.json", json.dumps(manifest, indent=2, ensure_ascii=False))
        z.write(ROOT / "LICENSE", folder + "LICENSE")
        z.write(ROOT / "CREDITS.md", folder + "CREDITS.md")
    print(target.relative_to(ROOT))


manifest = json.loads((SOURCE / "manifest.json").read_text("utf-8"))
version = manifest["version"]
DIST.mkdir(exist_ok=True)
pack(DIST / f"tilody-{version}.zip", "tilody/", manifest)
# The store gives the extension its own ID, so the key has to go.
pack(DIST / f"tilody-{version}-store.zip", "", {k: v for k, v in manifest.items() if k != "key"})
