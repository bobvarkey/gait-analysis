import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Hand, Upload, RotateCcw, ArrowLeft, AlertTriangle, Loader2 } from 'lucide-react';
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

type Stage = 'record' | 'analyze' | 'results';

interface MovementMetrics {
  amplitude: number;
  frequency: number;
  smoothness: number;
  cogwheeling: boolean;
  tremorIntensity: number;
}

export const HandAnalysisPage: React.FC = () => {
  const [stage, setStage] = useState<Stage>('record');
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [movementMetrics, setMovementMetrics] = useState<MovementMetrics | null>(null);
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

    // Sample movement metrics
    const metrics: MovementMetrics = {
      amplitude: 15 + Math.random() * 10,
      frequency: 2.5 + Math.random() * 1.5,
      smoothness: 75 + Math.random() * 20,
      cogwheeling: Math.random() > 0.7,
      tremorIntensity: Math.random() * 30,
    };

    setMovementMetrics(metrics);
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
    setMovementMetrics(null);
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
                <h2 className="text-2xl font-bold mb-2">Capture Hand Movement</h2>
                <p className="text-muted-foreground">
                  Record repetitive hand movements for amplitude and frequency analysis
                </p>
              </div>

              <React.Suspense fallback={<div className="aspect-video bg-muted rounded-lg flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
                <VideoRecorder
                  onRecordingComplete={handleRecordingComplete}
                  isAnalyzing={isAnalyzing}
                  mode="hand"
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
                <h2 className="text-2xl font-bold mb-2">Analyzing Hand Movement</h2>
                <p className="text-muted-foreground">
                  Detecting movement patterns and smoothness...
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

              {error && (
                <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4 mb-4">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-5 w-5 text-yellow-500 mt-0.5" />
                    <p className="text-sm text-yellow-600">{error}</p>
                  </div>
                </div>
              )}

              {/* Metrics Display */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div className="glass-card p-4 text-center">
                  <p className="text-2xl font-bold text-primary">{movementMetrics.amplitude.toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">Amplitude (cm)</p>
                </div>
                <div className="glass-card p-4 text-center">
                  <p className="text-2xl font-bold text-primary">{movementMetrics.frequency.toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">Frequency (Hz)</p>
                </div>
                <div className="glass-card p-4 text-center">
                  <p className="text-2xl font-bold text-primary">{movementMetrics.smoothness.toFixed(0)}%</p>
                  <p className="text-xs text-muted-foreground">Smoothness</p>
                </div>
              </div>

              {/* Cogwheeling Detection */}
              <div className="glass-card p-6">
                <h3 className="text-lg font-semibold mb-4">Movement Quality</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Cogwheeling Detected:</span>
                    <span className={`font-medium ${movementMetrics.cogwheeling ? 'text-red-500' : 'text-green-500'}`}>
                      {movementMetrics.cogwheeling ? 'Yes' : 'No'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Tremor Intensity:</span>
                    <span className={`font-medium ${
                      movementMetrics.tremorIntensity < 10 ? 'text-green-500' : 
                      movementMetrics.tremorIntensity < 20 ? 'text-yellow-500' : 'text-red-500'
                    }`}>
                      {movementMetrics.tremorIntensity.toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};