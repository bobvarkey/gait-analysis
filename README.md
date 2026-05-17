# gait-analysis-capture

[![Open in Bolt](https://bolt.new/static/open-in-bolt.svg)](https://bolt.new/~/sb1-3rq5khmf)

## Overview

A React-based gait analysis application with FreeMoCap motion capture integration for clinical movement analysis.

## Features

- **Video Recording**: Browser-based camera recording with positioning guides
- **FreeMoCap Integration**: Python backend for advanced motion capture processing
- **Patient Management**: Store and manage patient records with Supabase
- **Gait Analysis**: Automated gait metrics extraction including:
  - Stride length
  - Step width
  - Cadence (steps per minute)
  - Joint angles
  - Body sway

## Quick Start

### Frontend (React + Vite)

```bash
npm install
npm run dev
```

### FreeMoCap Backend (Python)

```bash
cd freemocap
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
python -m freemocap.api
```

See [FREEMOCAP_SETUP.md](FREEMOCAP_SETUP.md) for detailed setup instructions.

## Architecture

- **Frontend**: React + TypeScript + Vite + Tailwind CSS
- **Backend**: Python + FastAPI + FreeMoCap
- **Database**: Supabase (PostgreSQL)
- **Motion Capture**: FreeMoCap / MediaPipe

## Project Structure

```
gait-analysis-capture/
├── src/                    # React frontend
│   ├── components/         # UI components
│   ├── hooks/             # Custom React hooks
│   ├── pages/             # Page components
│   ├── services/        # API services
│   └── ...
├── freemocap/             # Python backend
│   ├── __init__.py
│   ├── api.py             # FastAPI server
│   ├── processor.py       # FreeMoCap integration
│   ├── config.py          # Configuration
│   └── requirements.txt   # Python dependencies
├── FREEMOCAP_SETUP.md     # FreeMoCap setup guide
└── README.md              # This file
```

## License

See FreeMoCap license (AGPL-3.0) for motion capture components.
