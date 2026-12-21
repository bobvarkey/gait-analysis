"""
Import helpers for the installed FreeMoCap library.

The local backend lives in a folder named ``freemocap/``, which would otherwise
shadow the official ``freemocap`` package on ``sys.path``. These helpers load
the site-packages library without importing this repository folder.
"""

from __future__ import annotations

import importlib
import sys
from pathlib import Path
from types import ModuleType
from typing import Optional

LOCAL_PACKAGE_DIR = Path(__file__).resolve().parent
REPO_ROOT = LOCAL_PACKAGE_DIR.parent


def _is_local_module(module: ModuleType) -> bool:
    origin = getattr(module, "__file__", None)
    if not origin:
        return False
    try:
        resolved = Path(origin).resolve()
    except OSError:
        return False
    return LOCAL_PACKAGE_DIR in resolved.parents or resolved.parent == LOCAL_PACKAGE_DIR


def import_official_module(dotted_name: str) -> ModuleType:
    """Import ``dotted_name`` from the installed FreeMoCap distribution."""
    stashed = {}
    for key in list(sys.modules):
        if key == "freemocap" or key.startswith("freemocap."):
            module = sys.modules[key]
            if _is_local_module(module):
                stashed[key] = sys.modules.pop(key)

    blocked = {
        "",
        str(REPO_ROOT),
        str(LOCAL_PACKAGE_DIR),
        str(Path.cwd()),
        str(Path.cwd().resolve()),
    }
    saved_path = sys.path[:]
    sys.path = [entry for entry in sys.path if entry not in blocked]

    try:
        return importlib.import_module(dotted_name)
    finally:
        sys.path = saved_path
        # Keep official modules loaded; restore local modules only if the
        # official import failed and the local package was previously present.
        if "freemocap" not in sys.modules:
            sys.modules.update(stashed)


def official_freemocap_available() -> bool:
    try:
        module = import_official_module("freemocap")
    except Exception:
        return False
    origin = getattr(module, "__file__", "") or ""
    return "site-packages" in origin.replace("\\", "/") or not _is_local_module(module)


def official_freemocap_version() -> Optional[str]:
    try:
        module = import_official_module("freemocap")
        return getattr(module, "__version__", None)
    except Exception:
        return None
