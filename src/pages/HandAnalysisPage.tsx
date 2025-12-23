import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Hand, Upload, RotateCcw, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { VideoRecorder } from '@/components/VideoRecorder';
import { VideoTrimmer } from '@/components/VideoTrimmer';
import { VideoAnalyzer } from '@/components/VideoAnalyzer';
import { MovementMetricsDisplay } from '@/components/MovementMetricsDisplay';
import { analyzeMovement, MovementMetrics } from '@/lib/movementAnalysis';
import { HandFrame } from '@/lib/poseDetection';

type Stage = 'record' | 'trim' | 'analyze' | 'results';

export const HandAnalysisPage: React.FC = () => {
  const [stage, setStage] = useState<Stage>('record');
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [movementMetrics, setMovementMetrics] = useState<MovementMetrics | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const handleRecordingComplete = useCallback((blob: Blob, url: string) => {
    setVideoBlob(blob);
    setVideoUrl(url);
    setStage('trim');
  }, []);

  const handleTrimComplete = useCallback((trimmedBlob: Blob) => {
    const url = URL.createObjectURL(trimmedBlob);
    setVideoBlob(trimmedBlob);
    setVideoUrl(url);
    setIsAnalyzing(true);
    setStage('analyze');
  }, []);

  const handleSkipTrim = useCallback(() => {
    setIsAnalyzing(true);
    setStage('analyze');
  }, []);

  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setVideoBlob(file);
      setVideoUrl(url);
      setStage('trim');
    }
  }, []);

  const handleAnalysisComplete = useCallback((frames: (HandFrame | any)[], duration: number) => {
    const handFrames = frames as HandFrame[];
    const metrics = analyzeMovement(handFrames, duration);
    
    setMovementMetrics(metrics);
    setIsAnalyzing(false);
    setStage('results');
  }, []);

  const handleReset = useCallback(() => {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    setVideoBlob(null);
    setVideoUrl('');
    setMovementMetrics(null);
    setAnalysisProgress(0);
    setIsAnalyzing(false);
    setStage('record');
  }, [videoUrl]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Hand className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Hand Movement Analysis</h1>
              <p className="text-xs text-muted-foreground">Amplitude, Frequency & Cogwheeling Detection</p>
            </div>
          </div>
          
          {stage === 'results' && (
            <Button onClick={handleReset} size="sm">
              <RotateCcw className="h-4 w-4 mr-2" />
              New Analysis
            </Button>
          )}
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-4xl">
        <AnimatePresence mode="wait">
          {/* Recording Stage */}
          {stage === 'record' && (
            <motion.div
              key="record"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold mb-2">Capture Hand Movement</h2>
                <p className="text-muted-foreground">
                  Record repetitive hand movements for amplitude and frequency analysis
                </p>
              </div>

              <VideoRecorder
                onRecordingComplete={handleRecordingComplete}
                isAnalyzing={isAnalyzing}
                mode="hand"
              />

              <div className="flex items-center gap-4">
                <div className="flex-1 h-px bg-border" />
                <span className="text-sm text-muted-foreground">or</span>
                <div className="flex-1 h-px bg-border" />
              </div>

              <label className="glass-card p-8 flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 transition-colors">
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <Upload className="h-8 w-8 text-muted-foreground mb-3" />
                <span className="text-sm font-medium">Upload existing video</span>
                <span className="text-xs text-muted-foreground mt-1">MP4, WebM, or MOV</span>
              </label>

              {/* Tips */}
              <div className="glass-card p-4">
                <h3 className="font-medium mb-3">Recording Guidelines:</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    Position hands clearly in frame throughout recording
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    Perform repetitive movements (finger tapping, pronation-supination)
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    Ensure good lighting for accurate tracking
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    Record for at least 10 seconds for frequency analysis
                  </li>
                </ul>
              </div>

              {/* Example Movements */}
              <div className="glass-card p-4">
                <h3 className="font-medium mb-3">Suggested Movement Tasks:</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-muted/30 rounded-lg">
                    <p className="text-sm font-medium">Finger Tapping</p>
                    <p className="text-xs text-muted-foreground">Rapidly tap thumb to index finger</p>
                  </div>
                  <div className="p-3 bg-muted/30 rounded-lg">
                    <p className="text-sm font-medium">Hand Opening</p>
                    <p className="text-xs text-muted-foreground">Open and close hand repeatedly</p>
                  </div>
                  <div className="p-3 bg-muted/30 rounded-lg">
                    <p className="text-sm font-medium">Pronation-Supination</p>
                    <p className="text-xs text-muted-foreground">Rotate forearm palm up/down</p>
                  </div>
                  <div className="p-3 bg-muted/30 rounded-lg">
                    <p className="text-sm font-medium">Finger Spread</p>
                    <p className="text-xs text-muted-foreground">Spread and close fingers</p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Trimming Stage */}
          {stage === 'trim' && videoUrl && (
            <motion.div
              key="trim"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-4"
            >
              <VideoTrimmer
                videoUrl={videoUrl}
                onTrimComplete={handleTrimComplete}
                onCancel={handleReset}
              />
              
              <div className="flex justify-center">
                <Button variant="ghost" onClick={handleSkipTrim}>
                  Skip trimming and analyze full video
                </Button>
              </div>
            </motion.div>
          )}

          {/* Analysis Stage */}
          {stage === 'analyze' && videoUrl && (
            <motion.div
              key="analyze"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="text-center mb-4">
                <h2 className="text-2xl font-bold mb-2">Analyzing Hand Movement</h2>
                <p className="text-muted-foreground">
                  Detecting movement patterns and smoothness...
                </p>
              </div>

              <VideoAnalyzer
                videoUrl={videoUrl}
                mode="hand"
                onAnalysisProgress={setAnalysisProgress}
                onAnalysisComplete={handleAnalysisComplete}
              />

              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Analysis Progress</span>
                  <span className="font-mono">{Math.round(analysisProgress)}%</span>
                </div>
                <Progress value={analysisProgress} className="h-2" />
              </div>
            </motion.div>
          )}

          {/* Results Stage */}
          {stage === 'results' && movementMetrics && (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="text-center mb-4">
                <h2 className="text-2xl font-bold mb-2 text-gradient">Analysis Complete</h2>
                <p className="text-muted-foreground">
                  Review your hand movement analysis results
                </p>
              </div>

              <MovementMetricsDisplay metrics={movementMetrics} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};
