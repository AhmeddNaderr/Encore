#!/usr/bin/env bash
# Headless Blender for this repo: Blender 5.3 as a Python module (PyPI "bpy", needs CPython 3.13)
# plus Mesa's software OpenGL (llvmpipe) so Workbench and EEVEE render without a GPU.
# download.blender.org is blocked in cloud sessions; PyPI and apt are not. Idempotent.
set -euo pipefail
VENV="${BLENDER_VENV:-/opt/blender-venv}"
if [[ ! -x "$VENV/bin/python" ]] || ! "$VENV/bin/python" -c "import bpy" 2>/dev/null; then
  uv venv "$VENV" --python 3.13
  uv pip install --python "$VENV/bin/python" "bpy==5.3.0"
fi
"$VENV/bin/python" -c "import PIL" 2>/dev/null || uv pip install --python "$VENV/bin/python" pillow   # textures painted in code
"$VENV/bin/python" -c "import skimage" 2>/dev/null || uv pip install --python "$VENV/bin/python" scikit-image scipy   # SDF sculpting (marching cubes)
if ! ldconfig -p | grep -q "libEGL.so.1"; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq libegl1 libgl1 libegl-mesa0 libgl1-mesa-dri libglx-mesa0 libxi6 libxkbcommon0 libsm6 libxrender1 libxxf86vm1 libxfixes3
fi
"$VENV/bin/python" -c "import bpy; print('Blender', bpy.app.version_string, 'ready at', '$VENV')"
