# FreeMoCap Integration Setup Guide

This guide explains how to set up and use the FreeMoCap motion capture integration with the Gait Analysis Capture application.

## Architecture Overview

The integration consists of two parts:

1. **Python Backend** (`freemocap/` directory) - FastAPI server that runs FreeMoCap processing
2. **React Frontend** - Components that communicate with the backend API

```
┌─────────────────┐      HTTP/REST      ┌─────────────────┐
│   React Frontend│ ─────────────────▶ │  Python Backend │
│  (Vite + TS)    │                     │  (FastAPI)      │
└─────────────────┘                     └─────────────────┘
                                               │
                                               ▼
                                        ┌─────────────────┐
                                        │   FreeMoCap     │
                                        │   (Python Lib)  │
                                        └─────────────────┘
```

## Prerequisites

- Python 3.10 or higher
- Node.js 18+ (already required for the frontend)
- pip package manager

## Setup Instructions

### 1. Install Python Dependencies

Create a virtual environment and install the required packages:

```bash
cd freemocap
python -m venv venv

# On Windows:
venv\Scripts\activate

# On macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Install FreeMoCap

FreeMoCap should be installed automatically with the requirements, but you can also install it separately:

```bash
pip install freemocap
```

### 3. Configure Environment Variables

Create a `.env` file in the `freemocap/` directory:

```bash
cd freemocap
cp .env.example .env  # If an example exists
```

Or create it manually with these variables:

```env
# API Configuration
FREEMOCAP_API_HOST=127.0.0.1
FREEMOCAP_API_PORT=8765
FREEMOCAP_API_PREFIX=/api/v1

# CORS (update with your frontend URL)
FREEMOCAP_CORS_ORIGINS=["http://localhost:5173"]

# Output directory for processed data
FREEMOCAP_OUTPUT_DIR=./freemocap_output

# Enable debug mode (optional)
FREEMOCAP_DEBUG=false
```

### 4. Start the Backend Server

```bash
# Make sure you're in the freemocap directory and virtual environment is active
python -m freemocap.api
```

The server will start on `http://127.0.0.1:8765` by default.

### 5. Update Frontend Configuration

Create or update the `.env` file in the project root:

```env
VITE_FREEMOCAP_API_URL=http://127.0.0.1:8765
```

### 6. Update Database Schema (Optional)

If using Supabase, add the following table for motion capture analyses:

```sql
CREATE TABLE motion_capture_analyses (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL,
    recording_duration FLOAT,
    frame_count INTEGER,
    fps FLOAT,
    joint_data JSONB,
    gait_metrics JSONB,
    raw_data JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Usage

### Starting the System

1. **Start the FreeMoCap backend:**
   ```bash
   cd freemocap
   source venv/bin/activate  # or venv\Scripts\activate on Windows
   python -m freemocap.api
   ```

2. **Start the frontend (in a new terminal):**
   ```bash
   npm run dev
   ```

3. Open the browser to `http://localhost:5173`

### Processing a Video

1. Record a video using the camera component
2. The FreeMoCap processor will automatically start
3. Wait for processing to complete
4. View results and download JSON data or save to patient record

## API Endpoints

The backend provides these REST endpoints:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | API information |
| `/health` | GET | Health check |
| `/api/v1/process` | POST | Upload and process video |
| `/api/v1/results/{id}` | GET | Get processing results |
| `/api/v1/download/{id}` | GET | Download results as JSON |
| `/api/v1/sessions` | GET | List all sessions |
| `/api/v1/sessions/{id}` | DELETE | Delete a session |

## Troubleshooting

### FreeMoCap Not Available

If you see "FreeMoCap Not Available":

1. Check that the Python backend is running:
   ```bash
   curl http://127.0.0.1:8765/health
   ```

2. Verify the API URL in your frontend `.env` file

3. Check the backend logs for errors

### Installation Issues

If FreeMoCap fails to install:

1. Ensure you have Python 3.10+:
   ```bash
   python --version
   ```

2. Update pip:
   ```bash
   pip install --upgrade pip
   ```

3. Install MediaPipe separately if needed:
   ```bash
   pip install mediapipe opencv-python
   ```

### Port Conflicts

If port 8765 is already in use:

1. Change the port in your `.env`:
   ```env
   FREEMOCAP_API_PORT=8766
   ```

2. Update the frontend `.env`:
   ```env
   VITE_FREEMOCAP_API_URL=http://127.0.0.1:8766
   ```

## Development

### Adding New Features

To extend the motion capture functionality:

1. **Backend:** Edit files in `freemocap/`
   - `processor.py` - Add processing logic
   - `api.py` - Add new endpoints
   - `config.py` - Add configuration options

2. **Frontend:** Edit files in `src/`
   - `services/freemocapApi.ts` - Add API methods
   - `hooks/useFreeMoCap.ts` - Add hook functionality
   - `components/FreeMoCapProcessor.tsx` - Update UI

### Running Tests

```bash
# Backend tests
cd freemocap
pytest

# Frontend tests
cd ..
npm test
```

## Resources

- [FreeMoCap Documentation](https://freemocap.github.io/documentation)
- [FreeMoCap GitHub](https://github.com/freemocap/freemocap)
- [MediaPipe Pose Documentation](https://developers.google.com/mediapipe/solutions/vision/pose_landmarker)

## License

This integration follows the same license as the main FreeMoCap project (AGPL-3.0).