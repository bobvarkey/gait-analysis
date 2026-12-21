import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import type { MotionCaptureData } from '../services/freemocapApi';
import type { MotionCaptureResult } from '../services/mediapipeProcessor';
import { Download, FileJson, FileSpreadsheet, ChevronLeft, ChevronRight } from 'lucide-react';

type MotionData = MotionCaptureData | MotionCaptureResult;

interface ViewerJoint {
  x: number;
  y: number;
  z: number;
  confidence: number;
}

interface Motion3DViewerProps {
  motionData: MotionData | null;
  width?: number;
  height?: number;
  autoPlay?: boolean;
  showExport?: boolean;
  onExport?: (format: 'json' | 'csv') => void;
  isLoading?: boolean;
}

// Anatomical color zones for joints
const JOINT_COLORS: Record<string, number> = {
  // Head / neck
  nose: 0xe8d5b7, left_eye: 0xe8d5b7, right_eye: 0xe8d5b7,
  left_ear: 0xe8d5b7, right_ear: 0xe8d5b7, mouth_left: 0xe8d5b7,
  mouth_right: 0xe8d5b7,
  // Shoulders / arms
  left_shoulder: 0x5ba4cf, right_shoulder: 0x5ba4cf,
  leftShoulder: 0x5ba4cf, rightShoulder: 0x5ba4cf,
  left_elbow: 0x4a90d9, right_elbow: 0x4a90d9,
  leftElbow: 0x4a90d9, rightElbow: 0x4a90d9,
  left_wrist: 0x74b9e8, right_wrist: 0x74b9e8,
  leftWrist: 0x74b9e8, rightWrist: 0x74b9e8,
  // Hips / legs
  left_hip: 0x82c4a0, right_hip: 0x82c4a0,
  leftHip: 0x82c4a0, rightHip: 0x82c4a0,
  left_knee: 0x5faf83, right_knee: 0x5faf83,
  leftKnee: 0x5faf83, rightKnee: 0x5faf83,
  left_ankle: 0x90d4b0, right_ankle: 0x90d4b0,
  leftAnkle: 0x90d4b0, rightAnkle: 0x90d4b0,
  left_heel: 0xaee4c6, right_heel: 0xaee4c6,
  leftHeel: 0xaee4c6, rightHeel: 0xaee4c6,
  left_foot_index: 0xc0edd6, right_foot_index: 0xc0edd6,
  leftFootIndex: 0xc0edd6, rightFootIndex: 0xc0edd6,
};

const BONE_COLOR = 0x8ab4c8;
const DEFAULT_JOINT_COLOR = 0xc8d8e8;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object');

const asRecord = (value: unknown): Record<string, unknown> =>
  isRecord(value) ? value : {};

const toNumber = (value: unknown, fallback = 0): number => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

const normalizeJoint = (joint: unknown): ViewerJoint | null => {
  if (!isRecord(joint)) return null;

  return {
    x: toNumber(joint.x),
    y: toNumber(joint.y),
    z: toNumber(joint.z),
    confidence: toNumber(joint.confidence ?? joint.visibility, 0),
  };
};

const getFps = (data: MotionData): number => toNumber(asRecord(data).fps, 30) || 30;
const getDurationSeconds = (data: MotionData): number =>
  toNumber(asRecord(data).duration_seconds ?? asRecord(data).durationSeconds, 0);
const getSessionId = (data: MotionData): string =>
  String(asRecord(data).session_id ?? asRecord(data).sessionId ?? 'unknown');

const usesCamelCaseJoints = (data: MotionData): boolean => {
  const firstFrame = data.frames[0];
  return Boolean(firstFrame?.joints && 'leftShoulder' in firstFrame.joints);
};

const freemocapConnections = [
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'],
  ['right_shoulder', 'right_elbow'],
  ['left_elbow', 'left_wrist'],
  ['right_elbow', 'right_wrist'],
  ['left_shoulder', 'left_hip'],
  ['right_shoulder', 'right_hip'],
  ['left_hip', 'right_hip'],
  ['left_hip', 'left_knee'],
  ['right_hip', 'right_knee'],
  ['left_knee', 'left_ankle'],
  ['right_knee', 'right_ankle'],
  ['left_ankle', 'left_heel'],
  ['right_ankle', 'right_heel'],
  ['left_heel', 'left_foot_index'],
  ['right_heel', 'right_foot_index'],
];

const mediaPipeConnections = [
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'],
  ['rightShoulder', 'rightElbow'],
  ['leftElbow', 'leftWrist'],
  ['rightElbow', 'rightWrist'],
  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'],
  ['rightHip', 'rightKnee'],
  ['leftKnee', 'leftAnkle'],
  ['rightKnee', 'rightAnkle'],
  ['leftAnkle', 'leftHeel'],
  ['rightAnkle', 'rightHeel'],
  ['leftHeel', 'leftFootIndex'],
  ['rightHeel', 'rightFootIndex'],
];

export default function Motion3DViewer({
  motionData,
  width = 800,
  height = 600,
  autoPlay = true,
  showExport = true,
  onExport,
  isLoading = false,
}: Motion3DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const skeletonRef = useRef<THREE.Group | null>(null);
  const animationRef = useRef<number | null>(null);
  const frameIndexRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const orbitRef = useRef({ theta: 0, phi: Math.PI / 4, radius: 3.5 });
  const lastFrameTimeRef = useRef(0);
  const targetFrameTimeRef = useRef(1000 / 30); // 30 FPS default

  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [totalFrames, setTotalFrames] = useState(0);
  const [isViewerLoading, setIsViewerLoading] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const isMediaPipeFormat = (data: unknown): boolean =>
    Boolean(data && typeof data === 'object' && 'jointNames' in data && Array.isArray((data as Record<string, unknown>).jointNames));

  // Export functions
  const exportAsJSON = useCallback(() => {
    if (!motionData) return;
    
    const json = JSON.stringify(motionData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const sessionId = getSessionId(motionData) || 'motion';
    a.download = `motion-${sessionId.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onExport?.('json');
  }, [motionData, onExport]);

  const exportAsCSV = useCallback(() => {
    if (!motionData || !motionData.frames.length) return;

    const mediaPipe = isMediaPipeFormat(motionData);
    const motionRecord = asRecord(motionData);
    const jointNames = mediaPipe && Array.isArray(motionRecord.jointNames)
      ? motionRecord.jointNames as string[]
      : Object.keys(motionData.frames[0].joints);
    
    // Build CSV header
    const headers = ['frame', 'timestamp', ...jointNames.flatMap(j => [`${j}_x`, `${j}_y`, `${j}_z`, `${j}_confidence`])];
    
    // Build CSV rows
    const rows = motionData.frames.map((frame, idx) => {
      const timestamp = toNumber(frame.timestamp, idx / getFps(motionData));
      const joints = jointNames.map(jointName => {
        const joint = normalizeJoint(frame.joints[jointName]);
        if (!joint) return ['0', '0', '0', '0'];
        return [joint.x.toFixed(4), joint.y.toFixed(4), joint.z.toFixed(4), joint.confidence.toFixed(4)];
      }).flat();
      return [idx.toString(), timestamp.toFixed(3), ...joints];
    });

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const sessionId = getSessionId(motionData) || 'motion';
    a.download = `motion-${sessionId.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onExport?.('csv');
  }, [motionData, onExport]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setIsViewerLoading(true);

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1a);
    scene.fog = new THREE.FogExp2(0x0a0f1a, 0.06);
    sceneRef.current = scene;

    // Grid
    const gridHelper = new THREE.GridHelper(12, 24, 0x1a2a3a, 0x111d2a);
    gridHelper.position.y = -0.01;
    scene.add(gridHelper);

    // Ground plane
    const planeGeo = new THREE.PlaneGeometry(12, 12);
    const planeMat = new THREE.MeshStandardMaterial({
      color: 0x0d1520,
      roughness: 0.9,
      metalness: 0.1,
      transparent: true,
      opacity: 0.6,
    });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.02;
    scene.add(plane);

    // Camera
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.set(0, 1.5, 3.5);
    camera.lookAt(0, 0.8, 0);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x1a2a3a, 1.2);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xd0e8ff, 2.5);
    keyLight.position.set(3, 6, 4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x8ab4d0, 0.8);
    fillLight.position.set(-4, 3, -2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x4060a0, 1.0);
    rimLight.position.set(0, 2, -5);
    scene.add(rimLight);

    const pointLight = new THREE.PointLight(0x3a6080, 2.0, 5);
    pointLight.position.set(0, 1, 0);
    scene.add(pointLight);

    // Skeleton group
    const skeletonGroup = new THREE.Group();
    scene.add(skeletonGroup);
    skeletonRef.current = skeletonGroup;

    // Mouse controls
    const canvas = renderer.domElement;
    const onMouseDown = (e: MouseEvent) => {
      isDraggingRef.current = true;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastMouseRef.current.x;
      const dy = e.clientY - lastMouseRef.current.y;
      orbitRef.current.theta -= dx * 0.008;
      orbitRef.current.phi = Math.max(0.1, Math.min(Math.PI / 2, orbitRef.current.phi + dy * 0.008));
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const onMouseUp = () => { isDraggingRef.current = false; };
    const onWheel = (e: WheelEvent) => {
      orbitRef.current.radius = Math.max(1.5, Math.min(8, orbitRef.current.radius + e.deltaY * 0.005));
    };

    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('wheel', onWheel, { passive: true });

    setIsViewerLoading(false);

    // Animation loop
    const animate = (time: number) => {
      animationRef.current = requestAnimationFrame(animate);

      const { theta, phi, radius } = orbitRef.current;
      camera.position.set(
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi) + 0.8,
        radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(0, 0.8, 0);

      if (isPlaying && motionData && motionData.frames.length > 0) {
        const frameInterval = targetFrameTimeRef.current / playbackSpeed;
        if (time - lastFrameTimeRef.current >= frameInterval) {
          updateSkeleton();
          frameIndexRef.current = (frameIndexRef.current + 1) % motionData.frames.length;
          setCurrentFrame(frameIndexRef.current);
          lastFrameTimeRef.current = time;
        }
      }

      renderer.render(scene, camera);
    };
    animate(0);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('wheel', onWheel);
      renderer.dispose();
      if (renderer.domElement) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [width, height, motionData, isPlaying, playbackSpeed]);

  useEffect(() => {
    if (motionData) {
      setTotalFrames(motionData.frames.length);
      createSkeleton();
      frameIndexRef.current = 0;
      setCurrentFrame(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motionData]);

  const createSkeleton = () => {
    if (!skeletonRef.current || !motionData) return;

    while (skeletonRef.current.children.length > 0) {
      const child = skeletonRef.current.children[0];
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) child.material.dispose();
      }
      skeletonRef.current.remove(child);
    }

    const connections = usesCamelCaseJoints(motionData) ? mediaPipeConnections : freemocapConnections;

    connections.forEach(([parentJoint, childJoint]) => {
      [parentJoint, childJoint].forEach((name) => {
        if (!skeletonRef.current?.getObjectByName(name)) {
          const geo = new THREE.SphereGeometry(0.028, 20, 20);
          const color = JOINT_COLORS[name] ?? DEFAULT_JOINT_COLOR;
          const mat = new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.35,
            roughness: 0.2,
            metalness: 0.7,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.name = name;
          mesh.castShadow = true;
          skeletonRef.current?.add(mesh);
        }
      });

      const boneGeo = new THREE.BufferGeometry();
      const boneMat = new THREE.LineBasicMaterial({
        color: BONE_COLOR,
        transparent: true,
        opacity: 0.55,
        linewidth: 1,
      });
      const line = new THREE.Line(boneGeo, boneMat);
      line.name = `bone_${parentJoint}_${childJoint}`;
      skeletonRef.current?.add(line);
    });
  };

  const updateSkeleton = () => {
    if (!skeletonRef.current || !motionData) return;
    const frame = motionData.frames[frameIndexRef.current];
    if (!frame) return;

    const scale = 2.0;
    const irisDiameterM = 0.0117;
    // Simulate LiDAR depth correction if available in data
    const depthScale = "hasDepth" in motionData && Boolean(motionData.hasDepth) ? 1.0 : 0.85;

    Object.entries(frame.joints).forEach(([jointName, jointValue]) => {
      const joint = normalizeJoint(jointValue);
      if (!joint) return;

      const jointMesh = skeletonRef.current?.getObjectByName(jointName);
      if (jointMesh instanceof THREE.Mesh) {
        // Apply LiDAR-style depth correction to Z axis
        const correctedZ = joint.z * scale * depthScale;
        jointMesh.position.set(joint.x * scale, -joint.y * scale + 1, correctedZ);

        const mat = jointMesh.material as THREE.MeshStandardMaterial;
        const confidence = joint.confidence;
        const baseColor = JOINT_COLORS[jointName] ?? DEFAULT_JOINT_COLOR;

        if (confidence > 0.8) {
          mat.color.setHex(baseColor);
          mat.emissiveIntensity = 0.5;
          mat.opacity = 1;
        } else if (confidence > 0.5) {
          mat.color.setHex(baseColor);
          mat.emissiveIntensity = 0.25;
          mat.opacity = 0.8;
        } else {
          mat.color.setHex(0x334455);
          mat.emissiveIntensity = 0.05;
          mat.opacity = 0.4;
        }
      }
    });

    const connections = usesCamelCaseJoints(motionData) ? mediaPipeConnections : freemocapConnections;
    connections.forEach(([parentJoint, childJoint]) => {
      const parentMesh = skeletonRef.current?.getObjectByName(parentJoint);
      const childMesh = skeletonRef.current?.getObjectByName(childJoint);
      const boneLine = skeletonRef.current?.getObjectByName(`bone_${parentJoint}_${childJoint}`);

      if (parentMesh && childMesh && boneLine instanceof THREE.Line) {
        const positions = new Float32Array([
          parentMesh.position.x, parentMesh.position.y, parentMesh.position.z,
          childMesh.position.x, childMesh.position.y, childMesh.position.z,
        ]);
        boneLine.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        boneLine.geometry.attributes.position.needsUpdate = true;
      }
    });
  };

  const handlePlayPause = () => setIsPlaying(p => !p);

  const handleReset = () => {
    frameIndexRef.current = 0;
    setCurrentFrame(0);
    updateSkeleton();
  };

  const handleStepBackward = () => {
    if (!motionData) return;
    frameIndexRef.current = Math.max(0, frameIndexRef.current - 1);
    setCurrentFrame(frameIndexRef.current);
    setIsPlaying(false);
    updateSkeleton();
  };

  const handleStepForward = () => {
    if (!motionData) return;
    frameIndexRef.current = Math.min(motionData.frames.length - 1, frameIndexRef.current + 1);
    setCurrentFrame(frameIndexRef.current);
    setIsPlaying(false);
    updateSkeleton();
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newFrame = parseInt(e.target.value);
    frameIndexRef.current = newFrame;
    setCurrentFrame(newFrame);
    updateSkeleton();
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    targetFrameTimeRef.current = 1000 / (30 * speed);
  };

  // Loading state (from props)
  if (isLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center bg-[#0a0f1a] rounded-xl"
        style={{ width, height }}
      >
        <div className="w-12 h-12 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mb-4" />
        <p className="text-slate-400 text-sm">Loading motion data...</p>
      </div>
    );
  }

  // Internal loading (Three.js initialization)
  if (isViewerLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center bg-[#0a0f1a] rounded-xl"
        style={{ width, height }}
      >
        <div className="w-12 h-12 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mb-4" />
        <p className="text-slate-400 text-sm">Loading 3D viewer...</p>
      </div>
    );
  }

  // Empty state
  if (!motionData) {
    return (
      <div
        className="flex flex-col items-center justify-center bg-[#0a0f1a] rounded-xl"
        style={{ width, height }}
      >
        <div className="w-20 h-20 rounded-full border-2 border-slate-700 flex items-center justify-center mb-4">
          <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
        <p className="text-slate-400 text-lg font-medium mb-2">No Motion Data</p>
        <p className="text-slate-500 text-sm text-center max-w-xs">
          Record a motion session to view the 3D skeleton visualization
        </p>
      </div>
    );
  }

  // Error state - no frames
  if (motionData && (!motionData.frames || motionData.frames.length === 0)) {
    return (
      <div
        className="flex flex-col items-center justify-center bg-[#0a0f1a] rounded-xl"
        style={{ width, height }}
      >
        <div className="w-20 h-20 rounded-full border-2 border-yellow-600/50 flex items-center justify-center mb-4">
          <svg className="w-10 h-10 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <p className="text-slate-300 text-lg font-medium mb-2">Empty Recording</p>
        <p className="text-slate-500 text-sm text-center max-w-xs">
          Motion data was captured but contains no frames. Try recording again.
        </p>
      </div>
    );
  }

  const fps = getFps(motionData).toFixed(1);
  const duration = getDurationSeconds(motionData).toFixed(1);
  const sessionId = getSessionId(motionData).slice(0, 8);

  return (
    <div className="relative select-none" style={{ width, height }}>
      {/* Three.js canvas */}
      <div ref={containerRef} className="rounded-xl overflow-hidden" style={{ width, height }} />

      {/* Top-left session info */}
      <div className="absolute top-4 left-4 bg-black/40 backdrop-blur-md border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-300 space-y-0.5">
        <p className="font-semibold text-white tracking-wide uppercase text-[10px] mb-1 opacity-60">3D Motion</p>
        <p><span className="text-slate-500">Session</span> <span className="font-mono">{sessionId}</span></p>
        <p><span className="text-slate-500">FPS</span> <span>{fps}</span></p>
        <p><span className="text-slate-500">Duration</span> <span>{duration}s</span></p>
      </div>

      {/* Export buttons */}
      {showExport && (
        <div className="absolute top-4 right-4 flex gap-2">
          <button
            onClick={exportAsJSON}
            className="flex items-center gap-1.5 bg-black/40 backdrop-blur-md border border-white/10 hover:bg-white/10 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
            title="Export as JSON"
          >
            <FileJson className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            onClick={exportAsCSV}
            className="flex items-center gap-1.5 bg-black/40 backdrop-blur-md border border-white/10 hover:bg-white/10 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
            title="Export as CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      )}

      {/* Drag hint */}
      <div className="absolute top-16 right-4 bg-black/30 backdrop-blur-md border border-white/8 rounded-lg px-3 py-1.5 text-[10px] text-slate-500 tracking-wide">
        Drag to orbit · Scroll to zoom
      </div>

      {/* Bottom controls */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent rounded-b-xl px-4 pb-4 pt-8">
        {/* Scrubber */}
        <div className="mb-3">
          <input
            type="range"
            min="0"
            max={Math.max(0, totalFrames - 1)}
            value={currentFrame}
            onChange={handleSliderChange}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-slate-700"
            style={{
              background: `linear-gradient(to right, #5ba4cf ${totalFrames > 0 ? (currentFrame / (totalFrames - 1)) * 100 : 0}%, #1e3040 0%)`,
            }}
          />
          <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
            <span>Frame {currentFrame + 1}</span>
            <span>{totalFrames} frames</span>
          </div>
        </div>

        {/* Playback controls */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {/* Step backward */}
            <button
              onClick={handleStepBackward}
              className="flex items-center justify-center w-8 h-8 bg-slate-800/60 hover:bg-slate-700/60 border border-white/8 text-slate-300 rounded-lg transition-colors"
              title="Step backward"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Play/Pause */}
            <button
              onClick={handlePlayPause}
              className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              {isPlaying ? (
                <>
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" />
                  </svg>
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <polygon points="5,3 19,12 5,21" />
                  </svg>
                  <span>Play</span>
                </>
              )}
            </button>

            {/* Step forward */}
            <button
              onClick={handleStepForward}
              className="flex items-center justify-center w-8 h-8 bg-slate-800/60 hover:bg-slate-700/60 border border-white/8 text-slate-300 rounded-lg transition-colors"
              title="Step forward"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Reset */}
            <button
              onClick={handleReset}
              className="flex items-center space-x-1.5 bg-slate-800/60 hover:bg-slate-700/60 border border-white/8 text-slate-300 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              <span>Reset</span>
            </button>
          </div>

          {/* Speed control */}
          <div className="flex items-center space-x-1 bg-slate-800/40 rounded-lg px-2 py-1">
            <span className="text-[10px] text-slate-400 mr-1">Speed:</span>
            {[0.5, 1, 1.5, 2].map((speed) => (
              <button
                key={speed}
                onClick={() => handleSpeedChange(speed)}
                className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                  playbackSpeed === speed
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                {speed}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}