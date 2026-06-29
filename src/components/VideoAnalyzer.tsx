import React, { useRef, useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { detectPose, extractGaitFrame, extractHandFrame, GaitFrame, HandFrame, isTensorFlowSupported, getTensorFlowError } from '@/lib/poseDetection';
import * as poseDetection from '@tensorflow-models/pose-detection';
import { AlertCircle, Info } from 'lucide-react';

interface VideoAnalyzerProps {
  videoUrl: string;
  mode: 'gait' | 'hand';
  onAnalysisProgress: (progress: number) => void;
  onAnalysisComplete: (frames: (GaitFrame | HandFrame)[], duration: number) => void;
}

export const VideoAnalyzer: React.FC<VideoAnalyzerProps> = ({
  videoUrl,
  mode,
  onAnalysisProgress,
  onAnalysisComplete,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [currentPose, setCurrentPose] = useState<poseDetection.Pose | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tfSupported, setTfSupported] = useState<boolean | null>(null);

  useEffect(() => {
    setTfSupported(isTensorFlowSupported());
  }, []);

  const runAnalysis = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Check TensorFlow support
    if (!isTensorFlowSupported()) {
      setError('Pose detection is not available on this device. WebGL is required for AI-powered analysis.');
      // Complete with empty frames so the UI doesn't hang
      onAnalysisProgress(100);
      onAnalysisComplete([], video.duration || 0);
      return;
    }

    try {
      // Wait for video to be ready
      await new Promise<void>((resolve) => {
        if (video.readyState >= 2) {
          resolve();
        } else {
          video.onloadeddata = () => resolve();
        }
      });

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      const frames: (GaitFrame | HandFrame)[] = [];
      const duration = video.duration;
      const frameRate = 15; // Analyze at 15 fps
      const frameInterval = 1 / frameRate;
      let currentTime = 0;

      video.currentTime = 0;

      const processFrame = async (): Promise<void> => {
        return new Promise((resolve) => {
          const handleSeeked = async () => {
            video.removeEventListener('seeked', handleSeeked);

            ctx.drawImage(video, 0, 0);
            
            try {
              const poses = await detectPose(canvas);

              if (poses.length > 0) {
                setCurrentPose(poses[0]);
                
                const extractedFrame = mode === 'gait' 
                  ? extractGaitFrame(poses[0], currentTime)
                  : extractHandFrame(poses[0], currentTime);
                frames.push(extractedFrame);
              }
            } catch (poseError) {
              console.warn('Pose detection failed for frame:', poseError);
              // Continue with next frame even if this one fails
            }

            currentTime += frameInterval;
            onAnalysisProgress((currentTime / duration) * 100);

            if (currentTime < duration) {
              video.currentTime = currentTime;
              await processFrame();
            }

            resolve();
          };

          video.addEventListener('seeked', handleSeeked);
          if (currentTime === 0) {
            handleSeeked();
          }
        });
      };

      await processFrame();
      onAnalysisComplete(frames, duration);
    } catch (err) {
      console.error('Analysis failed:', err);
      setError(err instanceof Error ? err.message : 'Analysis failed. Please try again.');
    }
  }, [mode, onAnalysisProgress, onAnalysisComplete]);

  useEffect(() => {
    runAnalysis();
  }, [runAnalysis]);

  const drawSkeleton = (ctx: CanvasRenderingContext2D, pose: poseDetection.Pose) => {
    const connections = [
      ['nose', 'left_eye'],
      ['nose', 'right_eye'],
      ['left_eye', 'left_ear'],
      ['right_eye', 'right_ear'],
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
    ];

    ctx.strokeStyle = 'hsl(174, 72%, 56%)';
    ctx.lineWidth = 3;

    connections.forEach(([start, end]) => {
      const startPoint = pose.keypoints.find(kp => kp.name === start);
      const endPoint = pose.keypoints.find(kp => kp.name === end);

      if (startPoint && endPoint && startPoint.score! > 0.3 && endPoint.score! > 0.3) {
        ctx.beginPath();
        ctx.moveTo(startPoint.x, startPoint.y);
        ctx.lineTo(endPoint.x, endPoint.y);
        ctx.stroke();
      }
    });

    // Draw keypoints
    pose.keypoints.forEach(keypoint => {
      if (keypoint.score! > 0.3) {
        ctx.beginPath();
        ctx.arc(keypoint.x, keypoint.y, 6, 0, 2 * Math.PI);
        ctx.fillStyle = 'hsl(174, 72%, 56%)';
        ctx.fill();
        ctx.strokeStyle = 'hsl(215, 28%, 9%)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || !currentPose) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);
    drawSkeleton(ctx, currentPose);
  }, [currentPose]);

  if (error) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="video-container relative aspect-video flex items-center justify-center"
      >
        <div className="glass-card p-6 max-w-md text-center">
          <Info className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">Pose Detection Unavailable</h3>
          <p className="text-sm text-muted-foreground mb-4">{error}</p>
          <div className="text-xs text-muted-foreground space-y-2">
            <p>You can still:</p>
            <ul className="text-left space-y-1">
              <li>• Record and save videos</li>
              <li>• Load sample motion data</li>
              <li>• View 3D motion playback</li>
            </ul>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="video-container relative aspect-video"
    >
      <video
        ref={videoRef}
        src={videoUrl}
        className="absolute inset-0 w-full h-full object-cover opacity-50"
        playsInline
        muted
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full object-cover"
      />
      
      {/* Analysis Overlay */}
      <div className="absolute bottom-4 left-4 right-4">
        <div className="glass-card p-3 flex items-center gap-3">
          <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          <span className="text-sm font-medium">Analyzing pose data...</span>
        </div>
      </div>
    </motion.div>
  );
};
