"""
FreeMoCap Integration Module for Gait Analysis Capture

This module provides a FastAPI-based backend for processing motion capture data
using the FreeMoCap library.
"""

__version__ = "0.1.0"
__author__ = "Gait Analysis Capture Team"

from .processor import FreeMoCapProcessor
from .config import Settings

__all__ = ["FreeMoCapProcessor", "Settings"]