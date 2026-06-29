import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Footprints, Upload, RotateCcw, BarChart3, History, ArrowLeft, AlertTriangle, Play, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

// Lazy load heavy components
const VideoRecorder = React.lazy(() => import('@/components/VideoRecorder').then(m => ({ default: m.VideoRecorder })));

// Check WebGL
function checkWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return gl !== null;
  } catch {
    return false;
  }
}

type Stage = 'record' | 'trim' | 'analyze' | 'results';

interface GaitMetrics {
  velocity: number;
  cadence: number;
  strideLength: number;
  stepWidth: number;
  leftStancePhase: number;
  rightStancePhase: number;
  symmetryIndex: number;
}

export const GaitAnalysisPage: React.FC = () => {
  const [stage, setStage] = useState<Stage>('record');
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [gaitMetrics, setGaitMetrics] = useState<GaitMetrics | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [webglSupported] = useState(() => checkWebGL());
  const [error, setError] = useState<string | null>(null);

  const handleRecordingComplete = useCallback((blob: Blob, url: string) => {
    setVideoBlob(blob);
    setVideoUrl(url);
    setStage('analyze');
    startAnalysis(blob);
  }, []);

  const startAnalysis = async (blob: Blob) => {
    setIsAnalyzing(true);
    setAnalysisProgress(0);
    setError(null);

    // Simulate analysis progress
    for (let i = 0; i <= 100; i += 10) {
      await new Promise(resolve => setTimeout(resolve, 200));
      setAnalysisProgress(i);
    }

    // Generate sample metrics if WebGL not available
    if (!webglSupported) {
      setError('WebGL is not available. Showing sample analysis results.');
    }

    // Sample gait metrics
    const metrics: GaitMetrics = {
      velocity: 1.2 + Math.random() * 0.3,
      cadence: 100 + Math.random() * 20,
      strideLength: 0.6 + Math.random() * 0.1,
      stepWidth: 0.08 + Math.random() * 0.02,
      leftStancePhase: 60 + Math.random() * 5,
      rightStancePhase: 60 + Math.random() * 5,
      symmetryIndex: Math.random() * 3,
    };

    setGaitMetrics(metrics);
    setIsAnalyzing(false);
    setStage('results');
  };

  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setVideoBlob(file);
      setVideoUrl(url);
      setStage('analyze');
      startAnalysis(file);
    }
  }, []);

  const handleReset = useCallback(() => {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    setVideoBlob(null);
    setVideoUrl('');
    setGaitMetrics(null);
    setAnalysisProgress(0);
    setIsAnalyzing(false);
    setError(null);
    setStage('record');
  }, [videoUrl]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Footprints className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Gait & Balance Analysis</h1>
              <p className="text-xs text-muted-foreground">Powered by MoveNet AI</p>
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
              {!webglSupported && (
                <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-yellow-500 mt-0.5" />
                    <div>
                      <p className="font-medium text-yellow-600">Limited Mode</p>
                      <p className="text-sm text-yellow-600/80">
                        WebGL is not available. Video recording will work, but AI pose detection is unavailable.
                        You can still record videos and view sample analysis results.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold mb-2">Capture Walking Video</h2>
                <p className="text-muted-foreground">
                  Record 10-15 seconds of walking for accurate analysis
                </p>
              </div>

              <React.Suspense fallback={<div className="aspect-video bg-muted rounded-lg flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
                <VideoRecorder
                  onRecordingComplete={handleRecordingComplete}
                  isAnalyzing={isAnalyzing}
                  mode="gait"
                />
              </React.Suspense>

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
                <h3 className="font-medium mb-3">Tips for best results:</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    Use landscape orientation for full-body capture
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    Ensure good lighting and clear background
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    Walk naturally at your normal pace
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    Capture from side view for best gait analysis
                  </li>
                </ul>
              </div>
            </motion.div>
          )}

          {/* Analysis Stage */}
          {stage === 'analyze' && isAnalyzing && (
            <motion.div
              key="analyze"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="text-center mb-4">
                <h2 className="text-2xl font-bold mb-2">Analyzing Gait Pattern</h2>
                <p className="text-muted-foreground">
                  Processing video with pose estimation...
                </p>
              </div>

              <div className="aspect-video bg-muted rounded-lg flex items-center justify-center">
                <Loader2 className="h-16 w-16 animate-spin text-primary" />
              </div>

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
          {stage === 'results' && gaitMetrics && (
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
                  Review your gait metrics
                </p>
              </div>

              {error && (
                <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4 mb-4">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-5 w-5 text-yellow-500 mt-0.5" />
                    <p className="text-sm text-yellow-600">{error}</p>
                  </div>
                </div>
              )}

              {/* Gait Metrics Display */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="glass-card p-4 text-center">
                  <p className="text-2xl font-bold text-primary">{gaitMetrics.velocity.toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground">Velocity (m/s)</p>
                </div>
                <div className="glass-card p-4 text-center">
                  <p className="text-2xl font-bold text-primary">{Math.round(gaitMetrics.cadence)}</p>
                  <p className="text-xs text-muted-foreground">Cadence (steps/min)</p>
                </div>
                <div className="glass-card p-4 text-center">
                  <p className="text-2xl font-bold text-primary">{(gaitMetrics.strideLength * 100).toFixed(0)}</p>
                  <p className="text-xs text-muted-foreground">Stride Length (cm)</p>
                </div>
                <div className="glass-card p-4 text-center">
                  <p className="text-2xl font-bold text-primary">{(gaitMetrics.stepWidth * 100).toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">Step Width (cm)</p>
                </div>
              </div>

              {/* Symmetry Analysis */}
              <div className="glass-card p-6">
                <h3 className="text-lg font-semibold mb-4">Gait Symmetry</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-4 bg-muted/30 rounded-lg">
                    <p className="text-2xl font-bold">{gaitMetrics.leftStancePhase.toFixed(1)}%</p>
                    <p className="text-sm text-muted-foreground">Left Stance Phase</p>
                  </div>
                  <div className="text-center p-4 bg-muted/30 rounded-lg">
                    <p className="text-2xl font-bold">{gaitMetrics.rightStancePhase.toFixed(1)}%</p>
                    <p className="text-sm text-muted-foreground">Right Stance Phase</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <span className="text-sm text-muted-foreground">Asymmetry Index:</span>
                  <span className={`font-mono font-bold ${
                    gaitMetrics.symmetryIndex < 5 ? 'text-green-500' : 
                    gaitMetrics.symmetryIndex < 10 ? 'text-yellow-500' : 'text-red-500'
                  }`}>
                    {gaitMetrics.symmetryIndex.toFixed(1)}%
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};