"""Start the FreeMoCap gait-analysis API without shadowing the official library."""

from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from api import main  # noqa: E402

if __name__ == "__main__":
    main()
