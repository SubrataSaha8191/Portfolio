#!/bin/sh
# sculpt, then compress for the web
cd "$(dirname "$0")" && uv run -q python sculpt.py | grep == && npx -y @gltf-transform/cli meshopt ../public/models/hero.glb ../public/models/hero.min.glb --level medium | tail -1 && rm ../public/models/hero.glb
