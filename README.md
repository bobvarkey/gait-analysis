# Gait & Hand Analysis

A React-based movement analysis application with FreeMoCap motion capture integration for clinical gait and hand analysis.

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## Features

- **Video Recording**: Browser-based camera recording with positioning guides
- **FreeMoCap Integration**: Markerless multi-webcam 3D tracking at `/freemocap`
- **Patient Management**: Store and manage patient records with Supabase
- **Gait Analysis**: Automated gait metrics extraction including:
  - Stride length
  - Step width
  - Cadence (steps per minute)
  - Joint angles
  - Body sway
- **Hand Analysis**: Motion tracking and analysis for hand movements
- **3D Visualization**: Advanced 3D rendering of motion data

## Quick Start

### Frontend (React + Vite)

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

### FreeMoCap Backend (Python)

```bash
cd freemocap
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r freemocap/requirements.txt
python freemocap/run_api.py
```

See [FREEMOCAP_SETUP.md](FREEMOCAP_SETUP.md) for detailed setup instructions.

## How can I edit this code?

There are several ways of editing this application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## Architecture

- **Frontend**: React + TypeScript + Vite + Tailwind CSS + shadcn-ui
- **Backend**: Python + FastAPI + FreeMoCap
- **Database**: Supabase (PostgreSQL)
- **Motion Capture**: FreeMoCap / MediaPipe / TensorFlow.js

## Project Structure

```
gait-hand-analysis/
├── src/                    # React frontend
│   ├── components/         # UI components
│   ├── hooks/              # Custom React hooks
│   ├── pages/              # Page components
│   ├── services/           # API services
│   └── ...
├── freemocap/              # Python backend
│   ├── __init__.py
│   ├── api.py              # FastAPI server
│   ├── processor.py        # FreeMoCap integration
│   ├── config.py           # Configuration
│   └── requirements.txt    # Python dependencies
├── FREEMOCAP_SETUP.md      # FreeMoCap setup guide
└── README.md               # This file
```

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## License

See FreeMoCap license (AGPL-3.0) for motion capture components.