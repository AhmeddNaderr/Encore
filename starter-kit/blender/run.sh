#!/usr/bin/env bash
# Run a Blender (bpy) script headless: starter-kit/blender/run.sh path/to/script.py [args...]
# Engines: CYCLES (CPU, fast), BLENDER_WORKBENCH (fast previews), BLENDER_EEVEE (software GL; ~1 min first frame).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
VENV="${BLENDER_VENV:-/opt/blender-venv}"
[[ -x "$VENV/bin/python" ]] || "$HERE/setup.sh"
export LIBGL_ALWAYS_SOFTWARE=1
export PYTHONPATH="$HERE/lib${PYTHONPATH:+:$PYTHONPATH}"
exec "$VENV/bin/python" "$@" 2> >(grep -v -E "EGL_BAD_MATCH|DeprecationWarning|use_nodes|Draco is not available|MeshOptimizer is not available" >&2)
