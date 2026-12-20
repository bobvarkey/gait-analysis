import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Circle, Square, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export interface RecordedCameraClip {
  deviceId: string;
  label: string;
  blob: Blob;
  url: string;
}

interface MultiCameraRecorderProps {
  onRecordingComplete: (clips: RecordedCameraClip[], durationSeconds: number) => void;
}

export function MultiCameraRecorder({ onRecordingComplete }: MultiCameraRecorderProps) {
  const [devices, setDevices] = useState<CameraDeviceOption[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const streamsRef = useRef<Record<string, MediaStream>>({});
  const recordersRef = useRef<Record<string, MediaRecorder>>({});
  const chunksRef = useRef<Record<string, Blob[]>>({});
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const selectedDevices = useMemo(
    () => devices.filter((device) => selectedIds.includes(device.deviceId)),
    [devices, selectedIds],
  );

  const stopStreams = useCallback(() => {
    Object.values(streamsRef.current).forEach((stream) => {
      stream.getTracks().forEach((track) => track.stop());
    });
    streamsRef.current = {};
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      const probe = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      probe.getTracks().forEach((track) => track.stop());
      const all = await navigator.mediaDevices.enumerateDevices();
      const cameras = all
        .filter((device) => device.kind === 'videoinput')
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Camera ${index + 1}`,
        }));
      setDevices(cameras);
      setSelectedIds((current) => {
        if (current.length) return current.filter((id) => cameras.some((camera) => camera.deviceId === id));
        return cameras.slice(0, Math.min(2, cameras.length)).map((camera) => camera.deviceId);
      });
      setPermissionError(null);
    } catch (error) {
      setPermissionError(
        error instanceof Error
          ? error.message
          : 'Camera permission is required to list webcams.',
      );
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    return () => {
      stopStreams();
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [refreshDevices, stopStreams]);

  useEffect(() => {
    let cancelled = false;
    const startPreviews = async () => {
      stopStreams();
      for (const device of selectedDevices) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: device.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          streamsRef.current[device.deviceId] = stream;
          const video = videoRefs.current[device.deviceId];
          if (video) {
            video.srcObject = stream;
            await video.play().catch(() => undefined);
          }
        } catch (error) {
          setPermissionError(error instanceof Error ? error.message : 'Unable to open camera');
        }
      }
    };
    if (selectedDevices.length) startPreviews();
    return () => {
      cancelled = true;
    };
  }, [selectedDevices, stopStreams]);

  const toggleDevice = (deviceId: string) => {
    setSelectedIds((current) =>
      current.includes(deviceId) ? current.filter((id) => id !== deviceId) : [...current, deviceId],
    );
  };

  const startRecording = () => {
    chunksRef.current = {};
    recordersRef.current = {};
    selectedDevices.forEach((device) => {
      const stream = streamsRef.current[device.deviceId];
      if (!stream) return;
      const recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : undefined });
      chunksRef.current[device.deviceId] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current[device.deviceId].push(event.data);
      };
      recorder.start();
      recordersRef.current[device.deviceId] = recorder;
    });
    startedAtRef.current = Date.now();
    setElapsed(0);
    setIsRecording(true);
    timerRef.current = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 250);
  };

  const stopRecording = async () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    const clips: RecordedCameraClip[] = [];

    await Promise.all(
      selectedDevices.map(
        (device) =>
          new Promise<void>((resolve) => {
            const recorder = recordersRef.current[device.deviceId];
            if (!recorder) {
              resolve();
              return;
            }
            recorder.onstop = () => {
              const blob = new Blob(chunksRef.current[device.deviceId] || [], { type: 'video/webm' });
              clips.push({
                deviceId: device.deviceId,
                label: device.label,
                blob,
                url: URL.createObjectURL(blob),
              });
              resolve();
            };
            recorder.stop();
          }),
      ),
    );

    setIsRecording(false);
    onRecordingComplete(clips, durationSeconds);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Live multi-webcam recording</h3>
          <p className="text-sm text-muted-foreground">
            Select two or more ordinary webcams, then record a synchronized walking trial.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refreshDevices}>
          Refresh cameras
        </Button>
      </div>

      {permissionError && (
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-700">
          {permissionError} You can still upload multi-angle videos instead.
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {devices.map((device) => {
          const active = selectedIds.includes(device.deviceId);
          return (
            <button
              key={device.deviceId}
              type="button"
              onClick={() => toggleDevice(device.deviceId)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                active ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground'
              }`}
            >
              {device.label}
            </button>
          );
        })}
        {!devices.length && !permissionError && (
          <p className="text-sm text-muted-foreground">No cameras detected yet.</p>
        )}
      </div>

      <div className={`grid gap-3 ${selectedDevices.length > 1 ? 'md:grid-cols-2' : 'grid-cols-1'}`}>
        {selectedDevices.map((device) => (
          <div key={device.deviceId} className="video-container aspect-video bg-black">
            <video
              ref={(node) => {
                videoRefs.current[device.deviceId] = node;
              }}
              className="h-full w-full object-cover"
              muted
              playsInline
              autoPlay
            />
            <div className="absolute left-3 top-3 rounded-md bg-black/60 px-2 py-1 text-xs text-white">
              {device.label}
            </div>
          </div>
        ))}
      </div>

      {selectedDevices.length < 2 && (
        <p className="text-sm text-muted-foreground">
          One camera can still produce 3D pose estimates. Two or more cameras enable multi-view triangulation.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {!isRecording ? (
          <Button onClick={startRecording} disabled={!selectedDevices.length}>
            <Circle className="mr-2 h-4 w-4 fill-current" />
            Start synchronized recording
          </Button>
        ) : (
          <Button variant="destructive" onClick={stopRecording}>
            <Square className="mr-2 h-4 w-4" />
            Stop recording ({elapsed}s)
          </Button>
        )}
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Video className="h-4 w-4" />
          {selectedDevices.length} camera{selectedDevices.length === 1 ? '' : 's'} selected
        </span>
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Camera className="h-4 w-4" />
          Keep cameras fixed during the trial
        </span>
      </div>
    </div>
  );
}
