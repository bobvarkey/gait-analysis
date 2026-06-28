"""
FastAPI server for FreeMoCap 3D motion capture integration.

Provides RESTful endpoints for processing videos and retrieving
3D motion capture data for gait analysis.
"""

import logging
import tempfile
import shutil
import uuid
from pathlib import Path
from typing import Optional
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
import uvicorn

from .config import settings
from .processor import FreeMoCapProcessor, MotionCaptureResult3D

# Configure logging
logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Global processor instance
processor: Optional[FreeMoCapProcessor] = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application lifespan events."""
    # Startup
    global processor
    logger.info("Starting FreeMoCap 3D API server...")
    processor = FreeMoCapProcessor(output_dir=settings.OUTPUT_DIR)
    logger.info(f"FreeMoCap available: {processor.is_available()}")
    yield
    # Shutdown
    logger.info("Shutting down FreeMoCap API server...")


# Create FastAPI application
app = FastAPI(
    title="FreeMoCap 3D Gait Analysis API",
    description="REST API for 3D motion capture processing using FreeMoCap",
    version="0.2.0",
    lifespan=lifespan
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root():
    """Root endpoint with API information."""
    return {
        "service": "FreeMoCap 3D Gait Analysis API",
        "version": "0.2.0",
        "freemocap_available": processor.is_available() if processor else False,
        "features": [
            "3D motion capture from video",
            "Skeletal tracking with depth (Z-coordinate)",
            "Gait analysis metrics",
            "GLTF export for 3D visualization"
        ],
        "docs": "/docs"
    }


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "freemocap_available": processor.is_available() if processor else False,
        "version": "0.2.0"
    }


@app.post("/api/v1/process")
async def process_video(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(..., description="Video file to process"),
    use_calibration: bool = Query(False, description="Use camera calibration if available"),
    extract_gait_metrics: bool = Query(True, description="Calculate gait analysis metrics"),
    export_format: str = Query("json", description="Export format: json, gltf")
):
    """
    Upload and process a video file for 3D motion capture.

    - **file**: Video file (MP4, AVI, MOV)
    - **use_calibration**: Enable if camera calibration data is available
    - **extract_gait_metrics**: Calculate gait-specific metrics
    - **export_format**: Output format (json, gltf)

    Returns a session ID for retrieving 3D results.
    """
    if not processor:
        raise HTTPException(status_code=503, detail="Processor not initialized")

    # Validate file type
    allowed_extensions = {'.mp4', '.avi', '.mov', '.webm', '.mkv'}
    file_ext = Path(file.filename).suffix.lower()
    if file_ext not in allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type. Allowed: {', '.join(allowed_extensions)}"
        )

    # Generate session ID
    session_id = str(uuid.uuid4())

    # Create temporary file
    try:
        with tempfile.NamedTemporaryFile(
            suffix=file_ext,
            delete=False,
            dir=settings.OUTPUT_DIR
        ) as tmp_file:
            shutil.copyfileobj(file.file, tmp_file)
            temp_path = Path(tmp_file.name)

        logger.info(f"Received video: {file.filename}, saved to {temp_path}")

        # Process video with 3D reconstruction
        result = await processor.process_video(
            video_path=temp_path,
            session_id=session_id,
            use_calibrated_cameras=use_calibration
        )

        # Calculate gait metrics if requested
        if extract_gait_metrics:
            result.metadata["gait_metrics"] = processor.calculate_gait_metrics_3d(result)

        # Export results based on format
        session_dir = Path(settings.OUTPUT_DIR) / session_id
        session_dir.mkdir(parents=True, exist_ok=True)

        if export_format == "gltf":
            output_path = session_dir / "motion_capture.gltf"
            processor.export_to_gltf(result, output_path)
        else:
            output_path = session_dir / "motion_capture.json"
            processor.export_to_json(result, output_path)

        # Cleanup temp file
        temp_path.unlink(missing_ok=True)

        return {
            "session_id": session_id,
            "status": "completed",
            "duration_seconds": result.duration_seconds,
            "frame_count": result.frame_count,
            "fps": result.fps,
            "joint_count": len(result.joint_names),
            "is_3d": True,
            "camera_parameters": result.camera_parameters,
            "results_url": f"/api/v1/results/{session_id}",
            "download_url": f"/api/v1/download/{session_id}",
            "gltf_url": f"/api/v1/download/{session_id}?format=gltf" if export_format == "gltf" else None
        }

    except Exception as e:
        logger.error(f"Processing failed: {e}")
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")


@app.get("/api/v1/results/{session_id}")
async def get_results(session_id: str, format: str = "json"):
    """
    Get 3D motion capture results for a session.

    - **session_id**: The session ID returned from process endpoint
    - **format**: Response format (json, gltf)
    """
    session_dir = Path(settings.OUTPUT_DIR) / session_id

    if format == "gltf":
        result_path = session_dir / "motion_capture.gltf"
        if not result_path.exists():
            raise HTTPException(status_code=404, detail="GLTF file not found")
        return FileResponse(
            path=result_path,
            filename=f"motion_capture_{session_id}.gltf",
            media_type="model/gltf+json"
        )
    else:
        result_path = session_dir / "motion_capture.json"
        if not result_path.exists():
            raise HTTPException(status_code=404, detail="Session not found")

        try:
            import json
            with open(result_path, 'r') as f:
                data = json.load(f)
            return data
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to load results: {str(e)}")


@app.get("/api/v1/download/{session_id}")
async def download_results(session_id: str, format: str = "json"):
    """
    Download 3D motion capture results.

    - **session_id**: The session ID returned from process endpoint
    - **format**: Download format (json, gltf)
    """
    session_dir = Path(settings.OUTPUT_DIR) / session_id

    if format == "gltf":
        result_path = session_dir / "motion_capture.gltf"
        media_type = "model/gltf+json"
        filename = f"motion_capture_{session_id}.gltf"
    else:
        result_path = session_dir / "motion_capture.json"
        media_type = "application/json"
        filename = f"motion_capture_{session_id}.json"

    if not result_path.exists():
        raise HTTPException(status_code=404, detail="Session not found")

    return FileResponse(
        path=result_path,
        filename=filename,
        media_type=media_type
    )


@app.get("/api/v1/visualization/{session_id}")
async def get_visualization_data(session_id: str):
    """
    Get optimized data for real-time 3D visualization.

    Returns skeleton data formatted for Three.js/WebGL rendering.
    """
    session_dir = Path(settings.OUTPUT_DIR) / session_id
    result_path = session_dir / "motion_capture.json"

    if not result_path.exists():
        raise HTTPException(status_code=404, detail="Session not found")

    try:
        import json
        with open(result_path, 'r') as f:
            data = json.load(f)

        # Optimize for visualization - reduce data size
        visualization_data = {
            "session_id": data["session_id"],
            "frame_count": data["frame_count"],
            "fps": data["fps"],
            "joint_names": data["joint_names"],
            "skeleton_connections": data.get("skeleton_connections", []),
            "camera_parameters": data.get("camera_parameters", {}),
            # Sample every N frames for preview
            "frames": [
                {
                    "frame_number": f["frame_number"],
                    "timestamp": f["timestamp"],
                    "joints": f["joints"]
                }
                for i, f in enumerate(data["frames"])
                if i % max(1, len(data["frames"]) // 100) == 0  # Sample to ~100 frames
            ]
        }

        return visualization_data

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load visualization data: {str(e)}")


@app.get("/api/v1/sessions")
async def list_sessions():
    """List all processed sessions."""
    sessions = []
    output_path = Path(settings.OUTPUT_DIR)

    if output_path.exists():
        for session_dir in output_path.iterdir():
            if session_dir.is_dir():
                result_file = session_dir / "motion_capture.json"
                if result_file.exists():
                    sessions.append({
                        "session_id": session_dir.name,
                        "created": result_file.stat().st_ctime,
                        "results_url": f"/api/v1/results/{session_dir.name}",
                        "visualization_url": f"/api/v1/visualization/{session_dir.name}"
                    })

    return {"sessions": sessions}


@app.delete("/api/v1/sessions/{session_id}")
async def delete_session(session_id: str):
    """
    Delete a session and its results.

    - **session_id**: The session ID to delete
    """
    session_path = Path(settings.OUTPUT_DIR) / session_id

    if not session_path.exists():
        raise HTTPException(status_code=404, detail="Session not found")

    try:
        shutil.rmtree(session_path)
        return {"message": f"Session {session_id} deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete session: {str(e)}")


def main():
    """Run the API server."""
    uvicorn.run(
        "freemocap.api:app",
        host=settings.API_HOST,
        port=settings.API_PORT,
        reload=settings.DEBUG,
        log_level="debug" if settings.DEBUG else "info"
    )


if __name__ == "__main__":
    main()