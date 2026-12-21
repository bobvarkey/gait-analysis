"""
FastAPI server for FreeMoCap 3D motion capture integration.

Provides REST endpoints for multi-camera processing, importing existing
FreeMoCap outputs, and retrieving 3D skeletal trajectories.
"""

from __future__ import annotations

import logging
import shutil
import threading
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

import uvicorn
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

try:
    from .config import settings
    from .importer import SUPPORTED_IMPORT_EXTENSIONS
    from .processor import FreeMoCapProcessor
except ImportError:
    from config import settings
    from importer import SUPPORTED_IMPORT_EXTENSIONS
    from processor import FreeMoCapProcessor

logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

processor: Optional[FreeMoCapProcessor] = None
jobs: Dict[str, Dict[str, Any]] = {}
jobs_lock = threading.Lock()

VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".webm", ".mkv"}


def _set_job(session_id: str, **updates: Any) -> None:
    with jobs_lock:
        job = jobs.setdefault(session_id, {})
        job.update(updates)


def _get_job(session_id: str) -> Optional[Dict[str, Any]]:
    with jobs_lock:
        job = jobs.get(session_id)
        return dict(job) if job else None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global processor
    logger.info("Starting FreeMoCap 3D API server...")
    Path(settings.OUTPUT_DIR).mkdir(parents=True, exist_ok=True)
    processor = FreeMoCapProcessor(output_dir=settings.OUTPUT_DIR)
    logger.info("Processor health: %s", processor.health())
    yield
    logger.info("Shutting down FreeMoCap API server...")


app = FastAPI(
    title="FreeMoCap 3D Gait Analysis API",
    description="REST API for markerless multi-camera 3D motion capture",
    version="0.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _require_processor() -> FreeMoCapProcessor:
    if not processor:
        raise HTTPException(status_code=503, detail="Processor not initialized")
    return processor


def _save_upload(upload: UploadFile, destination: Path) -> Path:
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("wb") as handle:
        shutil.copyfileobj(upload.file, handle)
    return destination


def _session_dir(session_id: str) -> Path:
    return Path(settings.OUTPUT_DIR) / session_id


def _run_processing_job(
    session_id: str,
    video_paths: List[Path],
    use_calibration: bool,
    extract_gait_metrics: bool,
    export_format: str,
    calibration_path: Optional[Path],
) -> None:
    current = _require_processor()

    def on_progress(progress: int, stage: str) -> None:
        _set_job(session_id, status="processing", progress=progress, stage=stage)

    try:
        _set_job(session_id, status="processing", progress=5, stage="Starting reconstruction")
        result = current.process_videos(
            video_paths=video_paths,
            session_id=session_id,
            use_calibrated_cameras=use_calibration,
            calibration_toml_path=calibration_path,
            progress_callback=on_progress,
        )
        if extract_gait_metrics:
            result.metadata["gait_metrics"] = current.calculate_gait_metrics_3d(result)

        session_dir = _session_dir(session_id)
        session_dir.mkdir(parents=True, exist_ok=True)
        current.export_to_json(result, session_dir / "motion_capture.json")
        if export_format == "gltf":
            current.export_to_gltf(result, session_dir / "motion_capture.gltf")

        _set_job(
            session_id,
            status="completed",
            progress=100,
            stage="Complete",
            duration_seconds=result.duration_seconds,
            frame_count=result.frame_count,
            fps=result.fps,
            joint_count=len(result.joint_names),
            camera_parameters=result.camera_parameters,
            pipeline=result.metadata.get("processing_pipeline"),
        )
    except Exception as exc:
        logger.exception("Processing failed for session %s", session_id)
        _set_job(session_id, status="failed", progress=100, stage="Failed", error=str(exc))


def _run_import_job(
    session_id: str,
    file_paths: List[Path],
    extract_gait_metrics: bool,
    fps: float,
) -> None:
    current = _require_processor()

    def on_progress(progress: int, stage: str) -> None:
        _set_job(session_id, status="processing", progress=progress, stage=stage)

    try:
        result = current.import_outputs(
            file_paths, session_id=session_id, fps=fps, progress_callback=on_progress
        )
        if extract_gait_metrics:
            result.metadata["gait_metrics"] = current.calculate_gait_metrics_3d(result)
        session_dir = _session_dir(session_id)
        session_dir.mkdir(parents=True, exist_ok=True)
        current.export_to_json(result, session_dir / "motion_capture.json")
        _set_job(
            session_id,
            status="completed",
            progress=100,
            stage="Import complete",
            duration_seconds=result.duration_seconds,
            frame_count=result.frame_count,
            fps=result.fps,
            joint_count=len(result.joint_names),
            camera_parameters=result.camera_parameters,
            pipeline="imported_output",
        )
    except Exception as exc:
        logger.exception("Import failed for session %s", session_id)
        _set_job(session_id, status="failed", progress=100, stage="Failed", error=str(exc))


@app.get("/")
async def root():
    current = processor
    health = current.health() if current else {}
    return {
        "service": "FreeMoCap 3D Gait Analysis API",
        "version": "0.3.0",
        "freemocap_available": bool(health.get("processor_ready")),
        "health": health,
        "features": [
            "Multi-webcam 3D reconstruction",
            "Official FreeMoCap headless processing when installed",
            "Import of FreeMoCap CSV / NPY / JSON outputs",
            "3D skeletal trajectories for gait analysis",
        ],
        "docs": "/docs",
    }


@app.get("/health")
async def health_check():
    current = processor
    health = current.health() if current else {"processor_ready": False}
    return {
        "status": "healthy" if current else "starting",
        "freemocap_available": bool(health.get("processor_ready")),
        "version": "0.3.0",
        **health,
    }


@app.post("/api/v1/process")
async def process_video(
    file: UploadFile = File(..., description="Video file to process"),
    use_calibration: bool = Query(False),
    extract_gait_metrics: bool = Query(True),
    export_format: str = Query("json"),
):
    return await process_multicam(
        files=[file],
        use_calibration=use_calibration,
        extract_gait_metrics=extract_gait_metrics,
        export_format=export_format,
        calibration=None,
    )


@app.post("/api/v1/process-multicam")
async def process_multicam(
    files: List[UploadFile] = File(..., description="One video per camera"),
    use_calibration: bool = Query(False),
    extract_gait_metrics: bool = Query(True),
    export_format: str = Query("json"),
    calibration: Optional[UploadFile] = File(None),
):
    _require_processor()
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one camera video")

    session_id = str(uuid.uuid4())
    session_dir = _session_dir(session_id)
    videos_dir = session_dir / "synchronized_videos"
    videos_dir.mkdir(parents=True, exist_ok=True)

    video_paths: List[Path] = []
    for index, upload in enumerate(files):
        suffix = Path(upload.filename or f"camera_{index}.mp4").suffix.lower() or ".mp4"
        if suffix not in VIDEO_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid file type {suffix}. Allowed: {', '.join(sorted(VIDEO_EXTENSIONS))}",
            )
        video_paths.append(_save_upload(upload, videos_dir / f"camera_{index}{suffix}"))

    calibration_path = None
    if calibration and calibration.filename:
        calibration_path = _save_upload(calibration, session_dir / "camera_calibration.toml")

    _set_job(
        session_id,
        status="queued",
        progress=1,
        stage="Queued",
        camera_count=len(video_paths),
    )

    thread = threading.Thread(
        target=_run_processing_job,
        args=(
            session_id,
            video_paths,
            use_calibration,
            extract_gait_metrics,
            export_format,
            calibration_path,
        ),
        daemon=True,
    )
    thread.start()

    return {
        "session_id": session_id,
        "status": "processing",
        "camera_count": len(video_paths),
        "is_3d": True,
        "status_url": f"/api/v1/status/{session_id}",
        "results_url": f"/api/v1/results/{session_id}",
        "download_url": f"/api/v1/download/{session_id}",
    }


@app.post("/api/v1/import")
async def import_outputs(
    files: List[UploadFile] = File(..., description="FreeMoCap CSV, NPY, or JSON outputs"),
    extract_gait_metrics: bool = Query(True),
    fps: float = Query(30.0),
):
    _require_processor()
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one output file")

    session_id = str(uuid.uuid4())
    import_dir = _session_dir(session_id) / "imported"
    import_dir.mkdir(parents=True, exist_ok=True)

    saved: List[Path] = []
    for upload in files:
        suffix = Path(upload.filename or "output.json").suffix.lower()
        if suffix not in SUPPORTED_IMPORT_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported import type {suffix}. Use CSV, NPY, or JSON.",
            )
        saved.append(_save_upload(upload, import_dir / (upload.filename or f"output{suffix}")))

    _set_job(session_id, status="queued", progress=1, stage="Queued import")
    thread = threading.Thread(
        target=_run_import_job,
        args=(session_id, saved, extract_gait_metrics, fps),
        daemon=True,
    )
    thread.start()
    return {
        "session_id": session_id,
        "status": "processing",
        "status_url": f"/api/v1/status/{session_id}",
        "results_url": f"/api/v1/results/{session_id}",
    }


@app.get("/api/v1/status/{session_id}")
async def get_status(session_id: str):
    job = _get_job(session_id)
    result_path = _session_dir(session_id) / "motion_capture.json"
    if job:
        payload = {"session_id": session_id, **job}
        if job.get("status") == "completed":
            payload["results_url"] = f"/api/v1/results/{session_id}"
        return payload
    if result_path.exists():
        return {
            "session_id": session_id,
            "status": "completed",
            "progress": 100,
            "stage": "Complete",
            "results_url": f"/api/v1/results/{session_id}",
        }
    raise HTTPException(status_code=404, detail="Session not found")


@app.get("/api/v1/results/{session_id}")
async def get_results(session_id: str, format: str = "json"):
    session_dir = _session_dir(session_id)
    job = _get_job(session_id)
    if job and job.get("status") == "processing":
        raise HTTPException(status_code=409, detail="Session is still processing")
    if job and job.get("status") == "failed":
        raise HTTPException(status_code=500, detail=job.get("error") or "Processing failed")

    if format == "gltf":
        result_path = session_dir / "motion_capture.gltf"
        if not result_path.exists():
            raise HTTPException(status_code=404, detail="GLTF file not found")
        return FileResponse(
            path=result_path,
            filename=f"motion_capture_{session_id}.gltf",
            media_type="model/gltf+json",
        )

    result_path = session_dir / "motion_capture.json"
    if not result_path.exists():
        raise HTTPException(status_code=404, detail="Session not found")
    import json

    with result_path.open("r") as handle:
        return json.load(handle)


@app.get("/api/v1/download/{session_id}")
async def download_results(session_id: str, format: str = "json"):
    session_dir = _session_dir(session_id)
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
    return FileResponse(path=result_path, filename=filename, media_type=media_type)


@app.get("/api/v1/visualization/{session_id}")
async def get_visualization_data(session_id: str):
    result_path = _session_dir(session_id) / "motion_capture.json"
    if not result_path.exists():
        raise HTTPException(status_code=404, detail="Session not found")
    import json

    with result_path.open("r") as handle:
        data = json.load(handle)
    step = max(1, len(data["frames"]) // 100)
    return {
        "session_id": data["session_id"],
        "frame_count": data["frame_count"],
        "fps": data["fps"],
        "joint_names": data["joint_names"],
        "skeleton_connections": data.get("skeleton_connections", []),
        "camera_parameters": data.get("camera_parameters", {}),
        "frames": [
            {
                "frame_number": frame["frame_number"],
                "timestamp": frame["timestamp"],
                "joints": frame["joints"],
            }
            for index, frame in enumerate(data["frames"])
            if index % step == 0
        ],
    }


@app.get("/api/v1/sessions")
async def list_sessions():
    sessions = []
    output_path = Path(settings.OUTPUT_DIR)
    if output_path.exists():
        for session_dir in output_path.iterdir():
            if session_dir.is_dir():
                result_file = session_dir / "motion_capture.json"
                if result_file.exists():
                    sessions.append(
                        {
                            "session_id": session_dir.name,
                            "created": result_file.stat().st_ctime,
                            "results_url": f"/api/v1/results/{session_dir.name}",
                            "visualization_url": f"/api/v1/visualization/{session_dir.name}",
                        }
                    )
    return {"sessions": sessions}


@app.delete("/api/v1/sessions/{session_id}")
async def delete_session(session_id: str):
    session_path = _session_dir(session_id)
    if not session_path.exists():
        raise HTTPException(status_code=404, detail="Session not found")
    shutil.rmtree(session_path)
    with jobs_lock:
        jobs.pop(session_id, None)
    return {"message": f"Session {session_id} deleted"}


def main():
    uvicorn.run(
        app,
        host=settings.API_HOST,
        port=settings.API_PORT,
        reload=False,
        log_level="debug" if settings.DEBUG else "info",
    )


if __name__ == "__main__":
    main()
