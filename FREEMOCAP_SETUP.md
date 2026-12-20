# FreeMoCap Integration Setup Guide

This guide explains how to run FreeMoCap as the markerless multi-webcam 3D tracking workflow in the Gait Analysis app.

## Architecture

1. **React frontend** — `/freemocap` capture page, multi-camera recorder, 3D viewer, and gait summaries
2. **Python backend** (`freemocap/`) — FastAPI service that reconstructs 3D skeletons from webcam videos or imported outputs
3. **Official FreeMoCap library** (optional) — used when installed and a calibration TOML is available
4. **Built-in reconstruction** — MediaPipe 2D pose plus multi-view triangulation when the official library is not installed

```
┌──────────────────┐     HTTP/REST      ┌─────────────────────────┐
│  React Frontend  │ ─────────────────▶ │  Python FreeMoCap API   │
│  Vite, port 8080 │                    │  127.0.0.1:8765         │
└──────────────────┘                    └────────────┬────────────┘
                                                     │
                          ┌──────────────────────────┼──────────────────────────┐
                          ▼                          ▼                          ▼
                 Official FreeMoCap         Multi-camera triangulation     Import CSV/NPY/JSON
                 headless pipeline          (MediaPipe + DLT)              existing sessions
```

The local backend folder is also named `freemocap/`. Start the API with `python freemocap/run_api.py` so it does not shadow an installed official `freemocap` package.

## Prerequisites

- Python 3.10, 3.11, or 3.12
- Node.js 18+
- One or more ordinary webcams, or previously recorded videos / FreeMoCap outputs

## Setup

### 1. Install Python dependencies

From the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r freemocap/requirements.txt
```

### 2. Optional: install official FreeMoCap

The app can reconstruct 3D skeletons without the official library. For the official calibrated multi-camera pipeline:

```bash
pip install 'freemocap==1.8.*'
```

Official multi-camera processing requires a Charuco calibration TOML from the same camera layout.

### 3. Start the backend

```bash
source .venv/bin/activate
python freemocap/run_api.py
```

The server listens on `http://127.0.0.1:8765`.

Health check:

```bash
curl http://127.0.0.1:8765/health
```

### 4. Start the frontend

```bash
npm install
npm run dev
```

Open `http://localhost:8080/freemocap`.

Optional frontend `.env` (do not commit secrets):

```env
VITE_FREEMOCAP_API_URL=http://127.0.0.1:8765
```

The Vite dev server uses port **8080**. CORS on the Python API already allows `http://localhost:8080` and `http://127.0.0.1:8080`.

## Using the workflow

1. Open **FreeMoCap 3D Tracking** from the home page or the gait capture screen.
2. Choose one of:
   - **Live webcams** — select two or more cameras and record a walking trial
   - **Upload videos** — add one video per camera angle
   - **Import outputs** — load an existing FreeMoCap `CSV`, `NPY`, or `JSON` session
3. Wait for reconstruction. Progress states come from `/api/v1/status/{session_id}`.
4. Review the 3D skeleton in the viewer and the research gait metrics.

If the Python service is not running, the page shows one-click setup commands. JSON and CSV files can still be imported in the browser. NPY import requires the backend.

## API endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health and backend capability check |
| `/api/v1/process` | POST | Process a single video |
| `/api/v1/process-multicam` | POST | Process one or more camera videos |
| `/api/v1/import` | POST | Import FreeMoCap CSV / NPY / JSON outputs |
| `/api/v1/status/{id}` | GET | Processing progress |
| `/api/v1/results/{id}` | GET | 3D skeletal trajectories |
| `/api/v1/download/{id}` | GET | Download JSON or glTF |
| `/api/v1/sessions` | GET | List sessions |
| `/api/v1/sessions/{id}` | DELETE | Delete a session |

## FreeMoCap output files

A processed official recording typically contains:

```
recording_folder/
  synchronized_videos/camera_0.mp4
  output_data/mediapipe_body_3d_xyz.npy
  output_data/mediapipe_skeleton_3d.npy
  output_data/*.csv
```

NPY arrays are shaped `(frames, markers, 3)`. Values larger than typical metre-scale coordinates are treated as millimetres and converted to metres.

## Troubleshooting

### Backend not available

```bash
curl http://127.0.0.1:8765/health
```

If that fails, start `python freemocap/run_api.py` from the repository root with the virtualenv active.

### Official FreeMoCap not detected

The health payload includes `freemocap_library_available`. If it is false, the built-in multi-camera pipeline still runs. Install `freemocap==1.8.*` and restart the API to enable the official headless processor.

### Port already in use

```bash
FREEMOCAP_API_PORT=8766 python freemocap/run_api.py
```

Then set `VITE_FREEMOCAP_API_URL=http://127.0.0.1:8766`.

## Tests

```bash
# Python backend
python -m pytest freemocap/tests

# Frontend
npm test
npm run typecheck
npm run lint
npm run build
```

## Clinical note

FreeMoCap 3D metrics on this page are research trajectory summaries. They do not change the app's existing clinical DGI scoring formulas or thresholds.

## Resources

- [FreeMoCap documentation](https://docs.freemocap.org/)
- [FreeMoCap GitHub](https://github.com/freemocap/freemocap)
