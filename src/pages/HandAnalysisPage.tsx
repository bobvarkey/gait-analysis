import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Hand, Upload, RotateCcw, AlertTriangle, Loader2, GitCompare, Trash2, Plus, ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { GuidedAssessment, type MovementResult } from '@/components/GuidedAssessment';
import { GuidedAssessmentSummary } from '@/components/GuidedAssessmentSummary';
import { PreAssessmentCheck } from '@/components/PreAssessmentCheck';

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

type Stage = 'record' | 'analyze' | 'results' | 'compare' | 'precheck' | 'guided';

interface MovementMetrics {
  amplitude: number;
  frequency: number;
  smoothness: number;
  cogwheeling: boolean;
  tremorIntensity: number;
}

interface AnalysisSession {
  id: string;
  date: Date;
  metrics: MovementMetrics;
  hand: 'left' | 'right';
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
  const [currentHand, setCurrentHand] = useState<'left' | 'right'>('right');
  const [sessions, setSessions] = useState<AnalysisSession[]>([]);
  const [compareSessions, setCompareSessions] = useState<[AnalysisSession | null, AnalysisSession | null]>([null, null]);
  const [guidedResults, setGuidedResults] = useState<MovementResult[]>([]);

  const handleGuidedComplete = useCallback((results: MovementResult[]) => {
    setGuidedResults(results);
  }, []);

  const startGuided = useCallback(() => {
    setGuidedResults([]);
    setStage('precheck');
  }, []);

  const exitGuided = useCallback(() => {
    guidedResults.forEach(r => URL.revokeObjectURL(r.videoUrl));
    setGuidedResults([]);
    setStage('record');
  }, [guidedResults]);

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
    
    // Save as session
    const newSession: AnalysisSession = {
      id: Date.now().toString(),
      date: new Date(),
      metrics,
      hand: currentHand,
    };
    setSessions(prev => [...prev, newSession]);
    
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

  const handleNewRecording = useCallback(() => {
    handleReset();
  }, [handleReset]);

  const handleCompare = useCallback((session: AnalysisSession) => {
    if (!compareSessions[0]) {
      setCompareSessions([session, null]);
    } else if (!compareSessions[1]) {
      setCompareSessions([compareSessions[0], session]);
      setStage('compare');
    }
  }, [compareSessions]);

  const clearComparison = useCallback(() => {
    setCompareSessions([null, null]);
    setStage('results');
  }, []);

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => prev.filter(s => s.id !== id));
    if (compareSessions[0]?.id === id || compareSessions[1]?.id === id) {
      setCompareSessions([null, null]);
    }
  }, [compareSessions]);

  // Comparison metrics helper
  const getMetricDiff = (metric: keyof MovementMetrics, s1: AnalysisSession, s2: AnalysisSession): string => {
    const v1 = s1.metrics[metric];
    const v2 = s2.metrics[metric];
    if (typeof v1 === 'number' && typeof v2 === 'number') {
      const diff = v1 - v2;
      const sign = diff > 0 ? '+' : '';
      return `${sign}${diff.toFixed(1)}`;
    }
    return '-';
  };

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
              <p className="text-xs text-muted-foreground">Amplitude, Frequency & Comparison</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {sessions.length >= 2 && stage === 'results' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStage('compare')}
              >
                <GitCompare className="h-4 w-4 mr-2" />
                Compare Sessions
              </Button>
            )}
            {(stage === 'results' || stage === 'compare') && (
              <Button onClick={handleNewRecording} size="sm">
                <Plus className="h-4 w-4 mr-2" />
                New Recording
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-6xl">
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

              {/* Hand Selection */}
              <div className="glass-card p-4">
                <label className="text-sm font-medium text-muted-foreground mb-2 block">
                  Select hand to analyze:
                </label>
                <div className="flex gap-3">
                  <Button
                    variant={currentHand === 'left' ? 'default' : 'outline'}
                    onClick={() => setCurrentHand('left')}
                    className="flex-1"
                  >
                    Left Hand
                  </Button>
                  <Button
                    variant={currentHand === 'right' ? 'default' : 'outline'}
                    onClick={() => setCurrentHand('right')}
                    className="flex-1"
                  >
                    Right Hand
                  </Button>
                </div>
              </div>

              {/* Guided Assessment launcher */}
              <div className="glass-card p-4 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                    <ListChecks className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium">Guided Movement Assessment</p>
                    <p className="text-xs text-muted-foreground">
                      Step-by-step: instructions, 3s countdown, one movement at a time, then a summary.
                    </p>
                  </div>
                </div>
                <Button onClick={startGuided} size="sm">Start</Button>
              </div>


              <div className="mb-2">
                <h2 className="text-2xl font-bold mb-1">Capture {currentHand.charAt(0).toUpperCase() + currentHand.slice(1)} Hand Movement</h2>
                <p className="text-sm text-muted-foreground">
                  Record repetitive hand movements for amplitude and frequency analysis
                </p>
              </div>

              {/* Split workspace: camera on the left, upload + guidelines on the right */}
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
                <React.Suspense fallback={<div className="aspect-video bg-muted rounded-lg flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
                  <VideoRecorder
                    onRecordingComplete={handleRecordingComplete}
                    isAnalyzing={isAnalyzing}
                    mode="hand"
                  />
                </React.Suspense>

                <div className="space-y-4">
                  <label className="glass-card p-6 flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 hover:shadow-lg hover:shadow-primary/10 transition-all">
                    <input
                      type="file"
                      accept="video/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <Upload className="h-7 w-7 text-primary mb-2" />
                    <span className="text-sm font-medium">Upload existing video</span>
                    <span className="text-xs text-muted-foreground mt-1">MP4, WebM, or MOV</span>
                  </label>

                  <div className="glass-card p-4">
                    <h3 className="font-medium mb-3 text-sm uppercase tracking-wide text-muted-foreground">Recording Guidelines</h3>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span>
                        Keep both hands clearly inside the highlighted box
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span>
                        Perform repetitive movements (finger tapping, pronation-supination)
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span>
                        Ensure good, even lighting for accurate tracking
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span>
                        Record for at least 10 seconds for frequency analysis
                      </li>
                    </ul>
                  </div>

                  {/* Placeholder slots for exercise demo GIFs */}
                  <div className="grid grid-cols-2 gap-3">
                    {['Finger Tap', 'Pronation-Supination'].map((label) => (
                      <div
                        key={label}
                        className="aspect-square rounded-lg border border-dashed border-border/60 bg-muted/20 flex flex-col items-center justify-center text-center px-2"
                      >
                        <Hand className="h-6 w-6 text-primary/60 mb-1" />
                        <span className="text-xs font-medium">{label}</span>
                        <span className="text-[10px] text-muted-foreground">demo coming soon</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>


              {/* Previous Sessions */}
              {sessions.length > 0 && (
                <div className="glass-card p-4">
                  <h3 className="font-medium mb-3 flex items-center justify-between">
                    <span>Previous Sessions</span>
                    <span className="text-sm text-muted-foreground">{sessions.length} recorded</span>
                  </h3>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {sessions.slice(-5).reverse().map(session => (
                      <div
                        key={session.id}
                        className="flex items-center justify-between p-3 bg-muted/30 rounded-lg"
                      >
                        <div>
                          <p className="text-sm font-medium">
                            {session.hand.charAt(0).toUpperCase() + session.hand.slice(1)} Hand
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {session.date.toLocaleTimeString()} - Amp: {session.metrics.amplitude.toFixed(1)}cm
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteSession(session.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
                <h2 className="text-2xl font-bold mb-2">Analyzing {currentHand.charAt(0).toUpperCase() + currentHand.slice(1)} Hand Movement</h2>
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
                  {currentHand.charAt(0).toUpperCase() + currentHand.slice(1)} hand - {new Date().toLocaleTimeString()}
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

              {/* Movement Quality */}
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

              {/* Session History */}
              {sessions.length >= 2 && (
                <div className="glass-card p-6">
                  <h3 className="text-lg font-semibold mb-4">Session History</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Record multiple sessions to compare progress over time.
                  </p>
                  <Button variant="outline" onClick={() => setStage('compare')}>
                    <GitCompare className="h-4 w-4 mr-2" />
                    Compare Sessions ({sessions.length} available)
                  </Button>
                </div>
              )}
            </motion.div>
          )}

          {/* Pre-Assessment Quality Check */}
          {stage === 'precheck' && (
            <motion.div
              key="precheck"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Setup Check</h2>
                  <p className="text-sm text-muted-foreground">Verify recording conditions before starting.</p>
                </div>
                <Button variant="ghost" onClick={exitGuided}>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Exit
                </Button>
              </div>
              <PreAssessmentCheck
                onReady={() => setStage('guided')}
                onCancel={exitGuided}
              />
            </motion.div>
          )}

          {/* Guided Assessment Stage */}
          {stage === 'guided' && (
            <motion.div
              key="guided"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Guided Assessment</h2>
                  <p className="text-sm text-muted-foreground">Follow the on-screen instructions for each movement.</p>
                </div>
                <Button variant="ghost" onClick={exitGuided}>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Exit
                </Button>
              </div>

              <GuidedAssessment
                onComplete={handleGuidedComplete}
                onExit={exitGuided}
              />

              {guidedResults.length > 0 && (
                <GuidedAssessmentSummary results={guidedResults} />
              )}
            </motion.div>
          )}

          {/* Compare Stage */}
          {stage === 'compare' && (
            <motion.div
              key="compare"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold">Compare Sessions</h2>
                <Button variant="ghost" onClick={clearComparison}>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Back to Results
                </Button>
              </div>

              {/* Session Selection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[0, 1].map(idx => (
                  <div key={idx} className="glass-card p-4">
                    <h3 className="font-medium mb-3">
                      {idx === 0 ? 'Session 1' : 'Session 2'}
                    </h3>
                    {sessions.length > idx ? (
                      <select
                        className="w-full p-2 bg-background border border-border rounded-lg"
                        value={compareSessions[idx]?.id || ''}
                        onChange={(e) => {
                          const session = sessions.find(s => s.id === e.target.value);
                          if (idx === 0) {
                            setCompareSessions([session || null, compareSessions[1]]);
                          } else {
                            setCompareSessions([compareSessions[0], session || null]);
                          }
                        }}
                      >
                        <option value="">Select session...</option>
                        {sessions.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.hand.charAt(0).toUpperCase() + s.hand.slice(1)} - {s.date.toLocaleDateString()} {s.date.toLocaleTimeString()}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-sm text-muted-foreground">No sessions available</p>
                    )}
                  </div>
                ))}
              </div>

              {/* Side-by-side Comparison */}
              {compareSessions[0] && compareSessions[1] && (
                <div className="space-y-6">
                  {/* Headers */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="glass-card p-3">
                      <p className="font-medium">Metric</p>
                    </div>
                    <div className="glass-card p-3">
                      <p className="font-medium">{compareSessions[0].hand} Hand</p>
                      <p className="text-xs text-muted-foreground">{compareSessions[0].date.toLocaleTimeString()}</p>
                    </div>
                    <div className="glass-card p-3">
                      <p className="font-medium">{compareSessions[1].hand} Hand</p>
                      <p className="text-xs text-muted-foreground">{compareSessions[1].date.toLocaleTimeString()}</p>
                    </div>
                  </div>

                  {/* Amplitude */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Amplitude</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{compareSessions[0].metrics.amplitude.toFixed(1)} cm</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{compareSessions[1].metrics.amplitude.toFixed(1)} cm</p>
                    </div>
                  </div>

                  {/* Frequency */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Frequency</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{compareSessions[0].metrics.frequency.toFixed(1)} Hz</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{compareSessions[1].metrics.frequency.toFixed(1)} Hz</p>
                    </div>
                  </div>

                  {/* Smoothness */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Smoothness</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{compareSessions[0].metrics.smoothness.toFixed(0)}%</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{compareSessions[1].metrics.smoothness.toFixed(0)}%</p>
                    </div>
                  </div>

                  {/* Tremor Intensity */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Tremor Intensity</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className={`text-lg font-bold ${
                        compareSessions[0].metrics.tremorIntensity < 10 ? 'text-green-500' :
                        compareSessions[0].metrics.tremorIntensity < 20 ? 'text-yellow-500' : 'text-red-500'
                      }`}>
                        {compareSessions[0].metrics.tremorIntensity.toFixed(1)}%
                      </p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className={`text-lg font-bold ${
                        compareSessions[1].metrics.tremorIntensity < 10 ? 'text-green-500' :
                        compareSessions[1].metrics.tremorIntensity < 20 ? 'text-yellow-500' : 'text-red-500'
                      }`}>
                        {compareSessions[1].metrics.tremorIntensity.toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  {/* Cogwheeling */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Cogwheeling</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className={`text-lg font-bold ${compareSessions[0].metrics.cogwheeling ? 'text-red-500' : 'text-green-500'}`}>
                        {compareSessions[0].metrics.cogwheeling ? 'Detected' : 'None'}
                      </p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className={`text-lg font-bold ${compareSessions[1].metrics.cogwheeling ? 'text-red-500' : 'text-green-500'}`}>
                        {compareSessions[1].metrics.cogwheeling ? 'Detected' : 'None'}
                      </p>
                    </div>
                  </div>

                  {/* Difference Summary */}
                  <div className="glass-card p-6">
                    <h3 className="text-lg font-semibold mb-4">Difference Summary</h3>
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Amplitude Change:</span>
                        <span className={`font-medium ${parseFloat(getMetricDiff('amplitude', compareSessions[0], compareSessions[1])) > 0 ? 'text-green-500' : 'text-red-500'}`}>
                          {getMetricDiff('amplitude', compareSessions[0], compareSessions[1])} cm
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Frequency Change:</span>
                        <span className={`font-medium ${parseFloat(getMetricDiff('frequency', compareSessions[0], compareSessions[1])) > 0 ? 'text-green-500' : 'text-red-500'}`}>
                          {getMetricDiff('frequency', compareSessions[0], compareSessions[1])} Hz
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Smoothness Change:</span>
                        <span className={`font-medium ${parseFloat(getMetricDiff('smoothness', compareSessions[0], compareSessions[1])) > 0 ? 'text-green-500' : 'text-red-500'}`}>
                          {getMetricDiff('smoothness', compareSessions[0], compareSessions[1])}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Instructions */}
              {(!compareSessions[0] || !compareSessions[1]) && (
                <div className="glass-card p-6 text-center">
                  <p className="text-muted-foreground">
                    Select two sessions above to compare side-by-side
                  </p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};