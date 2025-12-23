import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Scissors, Check, X, Play, Pause } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { motion } from 'framer-motion';

interface VideoTrimmerProps {
  videoUrl: string;
  onTrimComplete: (trimmedBlob: Blob) => void;
  onCancel: () => void;
}

export const VideoTrimmer: React.FC<VideoTrimmerProps> = ({
  videoUrl,
  onTrimComplete,
  onCancel,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [thumbnails, setThumbnails] = useState<string[]>([]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleLoadedMetadata = () => {
      setDuration(video.duration);
      setTrimEnd(video.duration);
      generateThumbnails(video);
    };

    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime);
      if (video.currentTime >= trimEnd) {
        video.currentTime = trimStart;
        video.pause();
        setIsPlaying(false);
      }
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('timeupdate', handleTimeUpdate);

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('timeupdate', handleTimeUpdate);
    };
  }, [trimStart, trimEnd]);

  const generateThumbnails = async (video: HTMLVideoElement) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const thumbnailCount = 10;
    const thumbs: string[] = [];
    
    canvas.width = 80;
    canvas.height = 45;

    for (let i = 0; i < thumbnailCount; i++) {
      const time = (video.duration / thumbnailCount) * i;
      video.currentTime = time;
      
      await new Promise(resolve => {
        video.onseeked = () => {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          thumbs.push(canvas.toDataURL());
          resolve(null);
        };
      });
    }

    setThumbnails(thumbs);
    video.currentTime = 0;
  };

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
    } else {
      if (video.currentTime < trimStart || video.currentTime >= trimEnd) {
        video.currentTime = trimStart;
      }
      video.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleTrimRangeChange = (values: number[]) => {
    const [start, end] = values;
    setTrimStart(start);
    setTrimEnd(end);
    
    if (videoRef.current) {
      videoRef.current.currentTime = start;
    }
  };

  const handleConfirmTrim = async () => {
    setIsProcessing(true);

    try {
      // For a real implementation, you would use ffmpeg.wasm or similar
      // Here we're using a simplified approach with MediaRecorder
      const video = videoRef.current;
      if (!video) return;

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d')!;

      const stream = canvas.captureStream(30);
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp9',
      });

      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        onTrimComplete(blob);
      };

      video.currentTime = trimStart;
      mediaRecorder.start();

      const drawFrame = () => {
        if (video.currentTime >= trimEnd) {
          mediaRecorder.stop();
          return;
        }
        ctx.drawImage(video, 0, 0);
        requestAnimationFrame(drawFrame);
      };

      video.play();
      drawFrame();
    } catch (error) {
      console.error('Error trimming video:', error);
      setIsProcessing(false);
    }
  };

  const formatTime = (time: number) => {
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    const ms = Math.floor((time % 1) * 10);
    return `${mins}:${secs.toString().padStart(2, '0')}.${ms}`;
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-card p-6 space-y-6"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Scissors className="h-5 w-5 text-primary" />
          <h3 className="text-lg font-semibold">Trim Video</h3>
        </div>
        <Button variant="ghost" size="icon" onClick={onCancel}>
          <X className="h-5 w-5" />
        </Button>
      </div>

      {/* Video Preview */}
      <div className="video-container aspect-video">
        <video
          ref={videoRef}
          src={videoUrl}
          className="w-full h-full object-cover"
          playsInline
        />
        
        {/* Play/Pause Overlay */}
        <button
          onClick={togglePlayback}
          className="absolute inset-0 flex items-center justify-center bg-background/20 opacity-0 hover:opacity-100 transition-opacity"
        >
          {isPlaying ? (
            <Pause className="h-16 w-16 text-foreground" />
          ) : (
            <Play className="h-16 w-16 text-foreground" />
          )}
        </button>
      </div>

      {/* Thumbnail Timeline */}
      <div className="relative">
        <div className="flex gap-0.5 rounded-lg overflow-hidden h-12">
          {thumbnails.map((thumb, i) => (
            <img
              key={i}
              src={thumb}
              alt=""
              className="flex-1 h-full object-cover"
            />
          ))}
        </div>
        
        {/* Trim Range Indicator */}
        <div
          className="absolute top-0 h-full bg-primary/30 border-2 border-primary rounded pointer-events-none"
          style={{
            left: `${(trimStart / duration) * 100}%`,
            width: `${((trimEnd - trimStart) / duration) * 100}%`,
          }}
        />
      </div>

      {/* Range Slider */}
      <div className="space-y-2">
        <Slider
          value={[trimStart, trimEnd]}
          min={0}
          max={duration}
          step={0.1}
          onValueChange={handleTrimRangeChange}
          className="w-full"
        />
        
        <div className="flex justify-between text-sm text-muted-foreground font-mono">
          <span>Start: {formatTime(trimStart)}</span>
          <span>Duration: {formatTime(trimEnd - trimStart)}</span>
          <span>End: {formatTime(trimEnd)}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <Button
          variant="outline"
          className="flex-1"
          onClick={onCancel}
          disabled={isProcessing}
        >
          Cancel
        </Button>
        <Button
          className="flex-1"
          onClick={handleConfirmTrim}
          disabled={isProcessing}
        >
          {isProcessing ? (
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
              Processing...
            </div>
          ) : (
            <>
              <Check className="h-4 w-4 mr-2" />
              Apply Trim
            </>
          )}
        </Button>
      </div>

      {/* Hidden canvas for thumbnail generation */}
      <canvas ref={canvasRef} className="hidden" />
    </motion.div>
  );
};
