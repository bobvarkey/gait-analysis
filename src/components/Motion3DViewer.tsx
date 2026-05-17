/**
 * Motion3DViewer Component
 *
 * A Three.js-based 3D visualization component for displaying
 * skeletal motion capture data from FreeMoCap.
 */

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { motion } from '../services/freemocapApi';
import { MotionCaptureResult } from '../services/mediapipeProcessor';

interface Motion3DViewerProps {
  motionData: motion.MotionCaptureData | MotionCaptureResult | null;
  width?: number;
  height?: number;
  autoPlay?: boolean;
}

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

  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [totalFrames, setTotalFrames] = useState(0);

  // Skeleton connections (parent -> child joints) - FreeMoCap format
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

  // MediaPipe format connections (camelCase)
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

  useEffect(() => {
    if (!containerRef.current) return;

    // Initialize Three.js scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    sceneRef.current = scene;

    // Add grid
    const gridHelper = new THREE.GridHelper(10, 10, 0x444444, 0x222222);
    scene.add(gridHelper);

    // Add axes
    const axesHelper = new THREE.AxesHelper(2);
    scene.add(axesHelper);

    // Setup camera
    const camera = new THREE.PerspectiveCamera(
      75,
      width / height,
      0.1,
      1000
    );
    camera.position.set(0, 1.5, 3);
    camera.lookAt(0, 0.5, 0);
    cameraRef.current = camera;

    // Setup renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Add lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 10, 5);
    scene.add(directionalLight);

    // Create skeleton group
    const skeletonGroup = new THREE.Group();
    scene.add(skeletonGroup);
    skeletonRef.current = skeletonGroup;

    // Animation loop
    const animate = () => {
      animationRef.current = requestAnimationFrame(animate);

      if (isPlaying && motionData && motionData.frames.length > 0) {
        updateSkeleton();
        frameIndexRef.current =
          (frameIndexRef.current + 1) % motionData.frames.length;
        setCurrentFrame(frameIndexRef.current);
      }

      renderer.render(scene, camera);
    };
    animate();

    // Cleanup
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      renderer.dispose();
      if (containerRef.current && renderer.domElement) {
        containerRef.current.removeChild(renderer.domElement);
      }
    };
  }, [width, height, isPlaying, motionData]);

  // Update skeleton when data changes
  useEffect(() => {
    if (motionData) {
      setTotalFrames(motionData.frames.length);
      createSkeleton();
    }
  }, [motionData]);

  // Detect if data is MediaPipe format (has jointNames array)
  const isMediaPipeFormat = (data: any): boolean => {
    return data && 'jointNames' in data && Array.isArray(data.jointNames);
  };

  const createSkeleton = () => {
    if (!skeletonRef.current || !motionData) return;

    // Clear existing skeleton
    while (skeletonRef.current.children.length > 0) {
      const child = skeletonRef.current.children[0];
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) {
          child.material.dispose();
        }
      }
      skeletonRef.current.remove(child);
    }

    // Create joint spheres
    const jointGeometry = new THREE.SphereGeometry(0.03, 16, 16);
    const jointMaterial = new THREE.MeshPhongMaterial({ color: 0x00ff00 });

    // Use appropriate connections based on data format
    const connections = isMediaPipeFormat(motionData) ? mediaPipeConnections : freemocapConnections;

    // Create joint meshes
    connections.forEach((connection) => {
      const [parentJoint, childJoint] = connection;

      // Parent joint
      if (!skeletonRef.current?.getObjectByName(parentJoint)) {
        const parentMesh = new THREE.Mesh(jointGeometry, jointMaterial.clone());
        parentMesh.name = parentJoint;
        skeletonRef.current?.add(parentMesh);
      }

      // Child joint
      if (!skeletonRef.current?.getObjectByName(childJoint)) {
        const childMesh = new THREE.Mesh(jointGeometry, jointMaterial.clone());
        childMesh.name = childJoint;
        skeletonRef.current?.add(childMesh);
      }

      // Create bone (line) between joints
      const boneGeometry = new THREE.BufferGeometry();
      const boneMaterial = new THREE.LineBasicMaterial({ color: 0x00ff00 });
      const line = new THREE.Line(boneGeometry, boneMaterial);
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

    // Update joint positions
    Object.entries(frame.joints).forEach(([jointName, joint]) => {
      const jointMesh = skeletonRef.current?.getObjectByName(jointName);
      if (jointMesh && jointMesh instanceof THREE.Mesh) {
        // Scale factor to convert to reasonable 3D space
        const scale = 2;
        jointMesh.position.set(
          joint.x * scale,
          -joint.y * scale + 1, // Flip Y and offset for ground
          joint.z * scale
        );

        // Color based on confidence (MediaPipe uses 'visibility', FreeMoCap uses 'confidence')
        const material = jointMesh.material as THREE.MeshPhongMaterial;
        const confidence = 'confidence' in joint ? joint.confidence : joint.visibility;
        if (confidence > 0.8) {
          material.color.setHex(0x00ff00);
        } else if (confidence > 0.5) {
          material.color.setHex(0xffff00);
        } else {
          material.color.setHex(0xff0000);
        }
      }
    });

    // Update bones (lines between joints)
    connections.forEach((connection) => {
      const [parentJoint, childJoint] = connection;
      const parentMesh = skeletonRef.current?.getObjectByName(parentJoint);
      const childMesh = skeletonRef.current?.getObjectByName(childJoint);
      const boneLine = skeletonRef.current?.getObjectByName(
        `bone_${parentJoint}_${childJoint}`
      );

      if (parentMesh && childMesh && boneLine && boneLine instanceof THREE.Line) {
        const positions = new Float32Array([
          parentMesh.position.x,
          parentMesh.position.y,
          parentMesh.position.z,
          childMesh.position.x,
          childMesh.position.y,
          childMesh.position.z,
        ]);
        boneLine.geometry.setAttribute(
          'position',
          new THREE.BufferAttribute(positions, 3)
        );
        boneLine.geometry.attributes.position.needsUpdate = true;
      }
    });
  };

  const handlePlayPause = () => {
    setIsPlaying(!isPlaying);
  };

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
        className="flex items-center justify-center bg-gray-900 rounded-xl"
        style={{ width, height }}
      >
        <p className="text-gray-400">No motion data available</p>
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="rounded-xl overflow-hidden shadow-2xl"
        style={{ width, height }}
      />

      {/* Controls */}
      <div className="absolute bottom-4 left-4 right-4 bg-black/70 backdrop-blur-sm rounded-lg p-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={handlePlayPause}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            onClick={handleReset}
            className="bg-gray-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-gray-700 transition-colors"
          >
            Reset
          </button>

          <div className="flex-1">
            <input
              type="range"
              min="0"
              max={totalFrames - 1}
              value={currentFrame}
              onChange={handleSliderChange}
              className="w-full"
            />
            <div className="flex justify-between text-xs text-white mt-1">
              <span>Frame: {currentFrame + 1}</span>
              <span>Total: {totalFrames}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Info overlay */}
      <div className="absolute top-4 left-4 bg-black/70 backdrop-blur-sm rounded-lg p-3 text-white text-sm">
        <p className="font-semibold">3D Motion Capture</p>
        <p className="text-gray-300">
          Session: {(motionData.session_id || (motionData as any).sessionId || 'unknown').toString().slice(0, 8)}...
        </p>
        <p className="text-gray-300">
          FPS: {((motionData.fps || (motionData as any).fps) || 0).toFixed(1)}
        </p>
        <p className="text-gray-300">
          Duration: {((motionData.duration_seconds || (motionData as any).durationSeconds) || 0).toFixed(1)}s
        </p>
      </div>
    </div>
  );
}
