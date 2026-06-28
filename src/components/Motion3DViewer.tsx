import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { MotionCaptureData, JointData3D, FrameData3D } from '../services/freemocapApi';
import type { MotionCaptureResult } from '../services/mediapipeProcessor';

type AnyMotionData = MotionCaptureData | MotionCaptureResult;
type AnyJoint = JointData3D | { x: number; y: number; z: number; visibility: number };

interface Motion3DViewerProps {
  motionData: AnyMotionData | null;
  width?: number;
  height?: number;
  autoPlay?: boolean;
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

// Bone segment color (dim teal-silver)
const BONE_COLOR = 0x8ab4c8;
const DEFAULT_JOINT_COLOR = 0xc8d8e8;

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

  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [totalFrames, setTotalFrames] = useState(0);

  const isMediaPipeFormat = (data: any): boolean =>
    data && 'jointNames' in data && Array.isArray(data.jointNames);

  useEffect(() => {
    if (!containerRef.current) return;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1a);
    scene.fog = new THREE.FogExp2(0x0a0f1a, 0.06);
    sceneRef.current = scene;

    // Subtle grid — barely visible
    const gridHelper = new THREE.GridHelper(12, 24, 0x1a2a3a, 0x111d2a);
    gridHelper.position.y = -0.01;
    scene.add(gridHelper);

    // Ground reflection plane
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
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lighting — cinematic three-point setup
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

    // Point light at skeleton center for glow
    const pointLight = new THREE.PointLight(0x3a6080, 2.0, 5);
    pointLight.position.set(0, 1, 0);
    scene.add(pointLight);

    // Skeleton group
    const skeletonGroup = new THREE.Group();
    scene.add(skeletonGroup);
    skeletonRef.current = skeletonGroup;

    // Mouse orbit controls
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

    // Animation loop
    const animate = () => {
      animationRef.current = requestAnimationFrame(animate);

      // Orbit camera
      const { theta, phi, radius } = orbitRef.current;
      camera.position.set(
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi) + 0.8,
        radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(0, 0.8, 0);

      if (isPlaying && motionData && motionData.frames.length > 0) {
        updateSkeleton();
        frameIndexRef.current = (frameIndexRef.current + 1) % motionData.frames.length;
        setCurrentFrame(frameIndexRef.current);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('wheel', onWheel);
      renderer.dispose();
      if (containerRef.current && renderer.domElement) {
        containerRef.current.removeChild(renderer.domElement);
      }
    };
  }, [width, height, isPlaying, motionData]);

  useEffect(() => {
    if (motionData) {
      setTotalFrames(motionData.frames.length);
      createSkeleton();
    }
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

    const connections = isMediaPipeFormat(motionData) ? mediaPipeConnections : freemocapConnections;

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

      // Bone as a thin cylinder updated each frame via geometry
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

    const mediaPipeFormat = isMediaPipeFormat(motionData);
    const connections = mediaPipeFormat ? mediaPipeConnections : freemocapConnections;
    const scale = 2;

    Object.entries(frame.joints as Record<string, AnyJoint>).forEach(([jointName, joint]) => {
      const jointMesh = skeletonRef.current?.getObjectByName(jointName);
      if (jointMesh instanceof THREE.Mesh) {
        jointMesh.position.set(joint.x * scale, -joint.y * scale + 1, joint.z * scale);

        const mat = jointMesh.material as THREE.MeshStandardMaterial;
        const confidence = 'confidence' in joint ? joint.confidence : joint.visibility;
        const baseColor = JOINT_COLORS[jointName] ?? DEFAULT_JOINT_COLOR;

        if (confidence > 0.8) {
          mat.color.setHex(baseColor);
          mat.emissiveIntensity = 0.45;
          mat.opacity = 1;
        } else if (confidence > 0.5) {
          mat.color.setHex(baseColor);
          mat.emissiveIntensity = 0.2;
          mat.opacity = 0.7;
        } else {
          mat.color.setHex(0x334455);
          mat.emissiveIntensity = 0.0;
          mat.opacity = 0.3;
        }
      }
    });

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

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newFrame = parseInt(e.target.value);
    frameIndexRef.current = newFrame;
    setCurrentFrame(newFrame);
    updateSkeleton();
  };

  if (!motionData) {
    return (
      <div
        className="flex flex-col items-center justify-center bg-[#0a0f1a] rounded-xl"
        style={{ width, height }}
      >
        <div className="w-16 h-16 rounded-full border border-slate-700 flex items-center justify-center mb-3">
          <div className="w-8 h-8 rounded-full border border-slate-600" />
        </div>
        <p className="text-slate-500 text-sm tracking-wide">No motion data</p>
      </div>
    );
  }

  const md = motionData as Partial<MotionCaptureData> & Partial<MotionCaptureResult>;
  const fps = (md.fps || 0).toFixed(1);
  const duration = ((md.duration_seconds ?? (md as any).durationSeconds) || 0).toFixed(1);
  const sessionId = (md.session_id ?? (md as any).sessionId ?? 'unknown').toString().slice(0, 8);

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

      {/* Drag hint */}
      <div className="absolute top-4 right-4 bg-black/30 backdrop-blur-md border border-white/8 rounded-lg px-3 py-1.5 text-[10px] text-slate-500 tracking-wide">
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
            className="w-full h-1 rounded-full appearance-none cursor-pointer"
            style={{
              background: `linear-gradient(to right, #5ba4cf ${totalFrames > 0 ? (currentFrame / (totalFrames - 1)) * 100 : 0}%, #1e3040 0%)`,
            }}
          />
          <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
            <span>{currentFrame + 1}</span>
            <span>{totalFrames}</span>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center space-x-2">
          <button
            onClick={handlePlayPause}
            className="flex items-center space-x-2 bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            {isPlaying ? (
              <>
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" />
                </svg>
                <span>Pause</span>
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                  <polygon points="5,3 19,12 5,21" />
                </svg>
                <span>Play</span>
              </>
            )}
          </button>

          <button
            onClick={handleReset}
            className="flex items-center space-x-2 bg-slate-800/60 hover:bg-slate-700/60 border border-white/8 text-slate-300 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
