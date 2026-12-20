/**
 * FreeMoCap multi-camera 3D tracking workflow.
 */

import { lazy, Suspense, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Box,
  CheckCircle,
  Download,
  FileUp,
  Loader2,
  RefreshCw,
  Upload,
  Video,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useFreeMoCap } from '@/hooks/useFreeMoCap';
import { MultiCameraRecorder, type RecordedCameraClip } from '@/components/MultiCameraRecorder';
import GaitMetricsSummary from '@/components/GaitMetricsSummary';
import { toDisplayGaitMetrics } from '@/lib/freemocapMetrics';

const Motion3DViewer = lazy(() => import('./Motion3DViewer'));

type CaptureMode = 'live' | 'upload' | 'import';

const SETUP_COMMANDS = `python3 -m venv .venv
source .venv/bin/activate
pip install -r freemocap/requirements.txt
python freemocap/run_api.py`;

export default function FreeMoCapProcessor() {
  const {
    isProcessing,
    isAvailable,
    health,
    error,
    results,
    gaitMetrics,
    progress,
    stage,
    checkAvailability,
    processMultiCamera,
    importOutputs,
    reset,
  } = useFreeMoCap();

  const [mode, setMode] = useState<CaptureMode>('live');
  const [uploadedVideos, setUploadedVideos] = useState<File[]>([]);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [useCalibration, setUseCalibration] = useState(false);
  const [calibrationFile, setCalibrationFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayMetrics = useMemo(() => toDisplayGaitMetrics(gaitMetrics), [gaitMetrics]);

  const startProcessing = async (videos: Array<{ blob: Blob; filename: string }>) => {
    setLocalError(null);
    try {
      await processMultiCamera(videos, {
        useCalibration,
        extractGaitMetrics: true,
        calibrationFile,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Processing failed');
    }
  };

  const handleLiveComplete = async (clips: RecordedCameraClip[]) => {
    if (!clips.length) {
      setLocalError('No camera clips were recorded.');
      return;
    }
    await startProcessing(
      clips.map((clip, index) => ({
        blob: clip.blob,
        filename: `camera_${index}.webm`,
      })),
    );
  };

  const handleUploadProcess = async () => {
    if (!uploadedVideos.length) {
      setLocalError('Upload at least one camera video.');
      return;
    }
    await startProcessing(
      uploadedVideos.map((file, index) => ({
        blob: file,
        filename: file.name || `camera_${index}.mp4`,
      })),
    );
  };

  const handleImport = async () => {
    if (!importFiles.length) {
      setLocalError('Choose a FreeMoCap CSV, NPY, or JSON file.');
      return;
    }
    setLocalError(null);
    try {
      await importOutputs(importFiles);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Import failed');
    }
  };

  const handleDownload = () => {
    if (!results) return;
    const dataBlob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `freemocap_${results.session_id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (isAvailable === null) {
    return (
      <div className="glass-card flex items-center justify-center p-8">
        <Loader2 className="mr-2 h-6 w-6 animate-spin text-primary" />
        <span>Checking FreeMoCap backend...</span>
      </div>
    );
  }

  if (isProcessing) {
    return (
      <div className="glass-card space-y-4 p-6">
        <div className="flex items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <div>
            <h3 className="text-lg font-semibold">Reconstructing 3D skeleton</h3>
            <p className="text-sm text-muted-foreground">{stage}</p>
          </div>
        </div>
        <Progress value={progress} className="h-2" />
        <p className="text-sm text-muted-foreground">{Math.round(progress)}% complete</p>
      </div>
    );
  }

  if (results) {
    return (
      <div className="space-y-6">
        <div className="glass-card p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle className="mt-0.5 h-6 w-6 text-green-500" />
              <div>
                <h3 className="text-xl font-semibold">3D skeletal tracking complete</h3>
                <p className="text-sm text-muted-foreground">
                  {results.frame_count} frames · {results.fps.toFixed(1)} fps ·{' '}
                  {results.camera_parameters?.camera_count || 1} camera
                  {(results.camera_parameters?.camera_count || 1) === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Pipeline: {String(results.metadata?.processing_pipeline || results.metadata?.source)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={handleDownload}>
                <Download className="mr-2 h-4 w-4" />
                Download JSON
              </Button>
              <Button size="sm" onClick={reset}>
                New session
              </Button>
            </div>
          </div>

          <div className="w-full overflow-hidden rounded-xl">
            <Suspense
              fallback={
                <div className="flex h-[360px] items-center justify-center bg-[#0a0f1a]">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              }
            >
              <Motion3DViewer motionData={results} autoPlay showExport />
            </Suspense>
          </div>
        </div>

        {displayMetrics && (
          <GaitMetricsSummary metrics={displayMetrics} duration={results.duration_seconds} />
        )}

        {gaitMetrics && (
          <div className="glass-card grid grid-cols-2 gap-3 p-4 md:grid-cols-4">
            <Metric label="Stride length" value={`${gaitMetrics.stride_length.average.toFixed(2)} m`} />
            <Metric label="Step width" value={`${gaitMetrics.step_width.average.toFixed(2)} m`} />
            <Metric label="Cadence" value={`${Math.round(gaitMetrics.cadence.spm)} spm`} />
            <Metric label="Lateral sway" value={`${gaitMetrics.sway.lateral.toFixed(3)} m`} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isAvailable === false && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-yellow-500" />
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-yellow-700">FreeMoCap service is not running</h3>
              <p className="mt-1 text-sm text-yellow-700/90">
                Start the local Python backend, then retry. JSON and CSV outputs can still be imported in the browser.
              </p>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-black/40 p-3 text-xs text-yellow-50">
                {SETUP_COMMANDS}
              </pre>
              <Button className="mt-3" size="sm" onClick={() => checkAvailability()}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Retry connection
              </Button>
            </div>
          </div>
        </div>
      )}

      {isAvailable && health && (
        <div className="glass-card flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle className="h-4 w-4 text-green-500" />
            Backend ready
            {health.freemocap_library_available
              ? ` · official FreeMoCap ${health.freemocap_library_version || ''}`.trim()
              : ' · built-in multi-camera reconstruction'}
          </div>
          <p className="text-xs text-muted-foreground">
            {health.mediapipe_available ? 'MediaPipe pose engine available' : 'MediaPipe not installed'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <ModeButton active={mode === 'live'} onClick={() => setMode('live')} icon={Video} label="Live webcams" />
        <ModeButton active={mode === 'upload'} onClick={() => setMode('upload')} icon={Upload} label="Upload videos" />
        <ModeButton active={mode === 'import'} onClick={() => setMode('import')} icon={FileUp} label="Import outputs" />
      </div>

      {(error || localError) && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600">
          {localError || error}
        </div>
      )}

      {mode === 'live' && (
        <div className="glass-card p-4 sm:p-6">
          <MultiCameraRecorder onRecordingComplete={handleLiveComplete} />
        </div>
      )}

      {mode === 'upload' && (
        <div className="glass-card space-y-4 p-4 sm:p-6">
          <div>
            <h3 className="text-lg font-semibold">Upload multi-angle videos</h3>
            <p className="text-sm text-muted-foreground">
              Add one video per camera. Two or more synchronized views are reconstructed into a 3D skeleton.
            </p>
          </div>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border p-6 text-center hover:border-primary/50">
            <Upload className="mb-2 h-7 w-7 text-primary" />
            <span className="text-sm font-medium">Choose camera videos</span>
            <span className="text-xs text-muted-foreground">MP4, WebM, MOV, AVI, or MKV</span>
            <input
              type="file"
              accept="video/*"
              multiple
              className="hidden"
              onChange={(event) => setUploadedVideos(Array.from(event.target.files || []))}
            />
          </label>
          {uploadedVideos.length > 0 && (
            <ul className="space-y-1 text-sm text-muted-foreground">
              {uploadedVideos.map((file) => (
                <li key={file.name}>{file.name}</li>
              ))}
            </ul>
          )}
          <Button onClick={handleUploadProcess} disabled={!uploadedVideos.length || isAvailable === false}>
            Process videos into 3D skeleton
          </Button>
        </div>
      )}

      {mode === 'import' && (
        <div className="glass-card space-y-4 p-4 sm:p-6">
          <div>
            <h3 className="text-lg font-semibold">Import existing FreeMoCap outputs</h3>
            <p className="text-sm text-muted-foreground">
              Load 3D skeletal CSV, NPY, or JSON from a session you already captured.
            </p>
          </div>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border p-6 text-center hover:border-primary/50">
            <FileUp className="mb-2 h-7 w-7 text-primary" />
            <span className="text-sm font-medium">Choose CSV, NPY, or JSON</span>
            <input
              type="file"
              accept=".csv,.npy,.json,application/json,text/csv"
              multiple
              className="hidden"
              data-testid="freemocap-import-input"
              onChange={(event) => setImportFiles(Array.from(event.target.files || []))}
            />
          </label>
          {importFiles.length > 0 && (
            <ul className="space-y-1 text-sm text-muted-foreground">
              {importFiles.map((file) => (
                <li key={file.name}>{file.name}</li>
              ))}
            </ul>
          )}
          <Button onClick={handleImport} disabled={!importFiles.length}>
            Import skeletal trajectories
          </Button>
        </div>
      )}

      <div className="glass-card space-y-3 p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-primary" />
          <h3 className="font-medium">Reconstruction options</h3>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={useCalibration}
            onChange={(event) => setUseCalibration(event.target.checked)}
            className="mt-1"
          />
          <span>Use camera calibration when a Charuco TOML file is available</span>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-foreground">Optional calibration TOML</span>
          <input
            type="file"
            accept=".toml"
            onChange={(event) => setCalibrationFile(event.target.files?.[0] || null)}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Official FreeMoCap multi-camera processing needs a calibration file. Without it, the built-in pipeline
          triangulates from estimated webcam geometry and reports research metrics separately from clinical DGI scores.
        </p>
      </div>
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Box;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
        active ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-card/60 text-muted-foreground'
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/40 p-3 text-center">
      <p className="text-lg font-semibold text-primary">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
