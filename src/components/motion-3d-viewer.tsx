import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { MotionData } from "@/lib/pose-detection";

interface Props {
  motionData: MotionData | null;
  width?: number;
  height?: number;
  autoPlay?: boolean;
}

const JOINT_COLORS: Record<string, number> = {
  nose: 0xe8d5b7,
  left_shoulder: 0x5ba4cf, right_shoulder: 0x5ba4cf,
  left_elbow: 0x4a90d9, right_elbow: 0x4a90d9,
  left_wrist: 0x74b9e8, right_wrist: 0x74b9e8,
  left_hip: 0x82c4a0, right_hip: 0x82c4a0,
  left_knee: 0x5faf83, right_knee: 0x5faf83,
  left_ankle: 0x90d4b0, right_ankle: 0x90d4b0,
};
const BONE_COLOR = 0x8ab4c8;
const DEFAULT_JOINT_COLOR = 0xc8d8e8;

const CONNECTIONS: Array<[string, string]> = [
  ["left_shoulder", "right_shoulder"],
  ["left_shoulder", "left_elbow"],
  ["right_shoulder", "right_elbow"],
  ["left_elbow", "left_wrist"],
  ["right_elbow", "right_wrist"],
  ["left_shoulder", "left_hip"],
  ["right_shoulder", "right_hip"],
  ["left_hip", "right_hip"],
  ["left_hip", "left_knee"],
  ["right_hip", "right_knee"],
  ["left_knee", "left_ankle"],
  ["right_knee", "right_ankle"],
];

export default function Motion3DViewer({
  motionData,
  width = 720,
  height = 520,
  autoPlay = true,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const skeletonRef = useRef<THREE.Group | null>(null);
  const animationRef = useRef<number | null>(null);
  const frameIndexRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const orbitRef = useRef({ theta: 0, phi: Math.PI / 3, radius: 3.5 });
  const motionDataRef = useRef<MotionData | null>(motionData);
  const isPlayingRef = useRef(autoPlay);

  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [totalFrames, setTotalFrames] = useState(0);

  useEffect(() => { motionDataRef.current = motionData; }, [motionData]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1a);
    scene.fog = new THREE.FogExp2(0x0a0f1a, 0.06);
    sceneRef.current = scene;

    const grid = new THREE.GridHelper(12, 24, 0x1a2a3a, 0x111d2a);
    grid.position.y = -0.01;
    scene.add(grid);

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12),
      new THREE.MeshStandardMaterial({ color: 0x0d1520, roughness: 0.9, metalness: 0.1, transparent: true, opacity: 0.6 }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.02;
    scene.add(plane);

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.set(0, 1.5, 3.5);
    camera.lookAt(0, 0.8, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x1a2a3a, 1.2));
    const key = new THREE.DirectionalLight(0xd0e8ff, 2.5);
    key.position.set(3, 6, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffb88c, 0.6);
    fill.position.set(-4, 3, -2);
    scene.add(fill);

    const skeleton = new THREE.Group();
    scene.add(skeleton);
    skeletonRef.current = skeleton;

    const canvas = renderer.domElement;
    const onDown = (e: MouseEvent) => { isDraggingRef.current = true; lastMouseRef.current = { x: e.clientX, y: e.clientY }; };
    const onUp = () => { isDraggingRef.current = false; };
    const onMove = (e: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastMouseRef.current.x;
      const dy = e.clientY - lastMouseRef.current.y;
      orbitRef.current.theta -= dx * 0.01;
      orbitRef.current.phi = Math.max(0.1, Math.min(Math.PI - 0.1, orbitRef.current.phi - dy * 0.01));
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const onWheel = (e: WheelEvent) => {
      orbitRef.current.radius = Math.max(1.5, Math.min(10, orbitRef.current.radius + e.deltaY * 0.002));
    };
    canvas.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: true });

    const animate = () => {
      animationRef.current = requestAnimationFrame(animate);
      const { theta, phi, radius } = orbitRef.current;
      camera.position.set(
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi) + 0.8,
        radius * Math.sin(phi) * Math.cos(theta),
      );
      camera.lookAt(0, 0.8, 0);

      const md = motionDataRef.current;
      if (isPlayingRef.current && md && md.frames.length > 0) {
        frameIndexRef.current = (frameIndexRef.current + 1) % md.frames.length;
        setCurrentFrame(frameIndexRef.current);
        updateSkeleton();
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      canvas.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      canvas.removeEventListener("wheel", onWheel);
      renderer.dispose();
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, [width, height]);

  useEffect(() => {
    if (!motionData) return;
    setTotalFrames(motionData.frames.length);
    frameIndexRef.current = 0;
    createSkeleton();
    updateSkeleton();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motionData]);

  function createSkeleton() {
    const group = skeletonRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const child = group.children[0];
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) child.material.dispose();
      } else if (child instanceof THREE.Line) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
      group.remove(child);
    }
    const names = new Set<string>();
    CONNECTIONS.forEach(([a, b]) => { names.add(a); names.add(b); });
    names.add("nose");
    for (const name of names) {
      const color = JOINT_COLORS[name] ?? DEFAULT_JOINT_COLOR;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.03, 18, 18),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.7 }),
      );
      mesh.name = name;
      group.add(mesh);
    }
    CONNECTIONS.forEach(([a, b]) => {
      const line = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({ color: BONE_COLOR, transparent: true, opacity: 0.6 }),
      );
      line.name = `bone_${a}_${b}`;
      group.add(line);
    });
  }

  function updateSkeleton() {
    const group = skeletonRef.current;
    const md = motionDataRef.current;
    if (!group || !md) return;
    const frame = md.frames[frameIndexRef.current];
    if (!frame) return;

    const scale = 3;
    Object.entries(frame.joints).forEach(([name, j]) => {
      const mesh = group.getObjectByName(name);
      if (mesh instanceof THREE.Mesh) {
        mesh.position.set(j.x * scale, -j.y * scale + 1.2, j.z * scale);
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const base = JOINT_COLORS[name] ?? DEFAULT_JOINT_COLOR;
        if (j.confidence > 0.8) { mat.color.setHex(base); mat.emissiveIntensity = 0.45; mat.opacity = 1; }
        else if (j.confidence > 0.5) { mat.color.setHex(base); mat.emissiveIntensity = 0.2; mat.opacity = 0.7; }
        else { mat.color.setHex(0x334455); mat.emissiveIntensity = 0; mat.opacity = 0.3; }
      }
    });
    CONNECTIONS.forEach(([a, b]) => {
      const pa = group.getObjectByName(a);
      const pb = group.getObjectByName(b);
      const line = group.getObjectByName(`bone_${a}_${b}`);
      if (pa && pb && line instanceof THREE.Line) {
        const positions = new Float32Array([
          pa.position.x, pa.position.y, pa.position.z,
          pb.position.x, pb.position.y, pb.position.z,
        ]);
        line.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        line.geometry.attributes.position.needsUpdate = true;
      }
    });
  }

  if (!motionData) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-card text-muted-foreground" style={{ width, height }}>
        <p className="font-mono text-[10px] uppercase tracking-widest">No motion data</p>
      </div>
    );
  }

  return (
    <div className="relative select-none rounded-lg overflow-hidden border border-border" style={{ width, height }}>
      <div ref={containerRef} style={{ width, height }} />
      <div className="absolute top-3 left-3 rounded-md bg-black/40 backdrop-blur px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-slate-300">
        {motionData.fps.toFixed(1)} fps · {motionData.durationSeconds.toFixed(1)}s · {motionData.frames.length} frames
      </div>
      <div className="absolute top-3 right-3 rounded-md bg-black/30 backdrop-blur px-2 py-1 text-[10px] text-slate-400">
        Drag to orbit · Scroll to zoom
      </div>
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8">
        <input
          type="range"
          min={0}
          max={Math.max(0, totalFrames - 1)}
          value={currentFrame}
          onChange={(e) => {
            const v = parseInt(e.target.value);
            frameIndexRef.current = v;
            setCurrentFrame(v);
            updateSkeleton();
          }}
          className="w-full h-1 cursor-pointer accent-primary"
        />
        <div className="mt-2 flex items-center gap-2">
          <button
            onClick={() => setIsPlaying((p) => !p)}
            className="rounded-md bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-white px-3 py-1.5 text-xs"
          >
            {isPlaying ? "Pause" : "Play"}
          </button>
          <button
            onClick={() => { frameIndexRef.current = 0; setCurrentFrame(0); updateSkeleton(); }}
            className="rounded-md bg-slate-800/60 hover:bg-slate-700/60 border border-white/10 text-slate-300 px-3 py-1.5 text-xs"
          >
            Reset
          </button>
          <span className="ml-auto font-mono text-[10px] text-slate-400">
            {currentFrame + 1}/{totalFrames}
          </span>
        </div>
      </div>
    </div>
  );
}
