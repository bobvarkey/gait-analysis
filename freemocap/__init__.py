"""
Local FreeMoCap integration backend for Gait Analysis.

This folder is the application service, not the official FreeMoCap library.
Start the API with ``python freemocap/run_api.py`` so the installed
``freemocap`` package can still be imported when it is available.
"""

__version__ = "0.3.0"

try:
    from .processor import FreeMoCapProcessor
    from .config import Settings
except ImportError:
    from processor import FreeMoCapProcessor
    from config import Settings

__all__ = ["FreeMoCapProcessor", "Settings"]
