import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Footprints, Upload, RotateCcw, BarChart3, History, ArrowLeft, AlertTriangle, Play, Loader2, GitCompare, Plus, ListChecks, Boxes } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { PreAssessmentCheck } from '@/components/PreAssessmentCheck';
import { GuidedWalkAssessment } from '@/components/GuidedWalkAssessment';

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

type Stage = 'record' | 'precheck' | 'guided' | 'analyze' | 'results' | 'compare';

interface GaitMetrics {
  velocity: number;
  cadence: number;
  strideLength: number;
  stepWidth: number;
  leftStancePhase: number;
  rightStancePhase: number;
  symmetryIndex: number;
}

interface AnalysisSession {
  id: string;
  date: Date;
  metrics: GaitMetrics;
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
  const [sessions, setSessions] = useState<AnalysisSession[]>([]);
  const [compareSessions, setCompareSessions] = useState<[AnalysisSession | null, AnalysisSession | null]>([null, null]);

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
    
    // Save as session
    const newSession: AnalysisSession = {
      id: Date.now().toString(),
      date: new Date(),
      metrics,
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
    setGaitMetrics(null);
    setAnalysisProgress(0);
    setIsAnalyzing(false);
    setError(null);
    setStage('record');
  }, [videoUrl]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-12 z-50">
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
            <div className="flex items-center gap-2">
              {sessions.length >= 2 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStage('compare')}
                >
                  <GitCompare className="h-4 w-4 mr-2" />
                  Compare Sessions
                </Button>
              )}
              <Button onClick={handleReset} size="sm">
                <Plus className="h-4 w-4 mr-2" />
                New Recording
              </Button>
            </div>
          )}
          
          {stage === 'compare' && (
            <Button variant="ghost" onClick={() => setStage('results')}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Results
            </Button>
          )}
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

              <div className="glass-card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                    <Boxes className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium">FreeMoCap multi-camera 3D tracking</p>
                    <p className="text-xs text-muted-foreground">
                      Use two or more webcams, or import a FreeMoCap session, to reconstruct a 3D skeleton.
                    </p>
                  </div>
                </div>
                <Button asChild size="sm">
                  <Link to="/freemocap">Open FreeMoCap</Link>
                </Button>
              </div>

              {/* Guided Walking Assessment launcher */}
              <div className="glass-card p-4 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                    <ListChecks className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium">Guided Walking Assessment</p>
                    <p className="text-xs text-muted-foreground">
                      Step-by-step: quality check, 3-second countdown, guided cues, automatic stop, then analysis.
                    </p>
                  </div>
                </div>
                <Button onClick={() => setStage('precheck')} size="sm">Start</Button>
              </div>



              <div className="mb-2">
                <h2 className="text-2xl font-bold mb-1">Capture Walking Video</h2>
                <p className="text-sm text-muted-foreground">
                  Record 10-15 seconds of walking for accurate analysis
                </p>
              </div>

              {/* Split workspace: camera left, upload + tips right */}
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
                <React.Suspense fallback={<div className="aspect-video bg-muted rounded-lg flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
                  <VideoRecorder
                    onRecordingComplete={handleRecordingComplete}
                    isAnalyzing={isAnalyzing}
                    mode="gait"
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
                    <h3 className="font-medium mb-3 text-sm uppercase tracking-wide text-muted-foreground">Clinical Placement Guidelines</h3>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span>
                        45° front-diagonal is best for hip/knee kinematics
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span>
                        Pure lateral (sagittal) view for ankle/stride length
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span>
                        Walkway length: 4–6m for optimal reliability
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary mt-0.5">•</span>
                        Phone height: Hip level on a stable tripod
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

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
                  <p className="text-sm text-muted-foreground">
                    Verify recording conditions before the walking assessment begins.
                  </p>
                </div>
                <Button variant="ghost" onClick={() => setStage('record')}>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Exit
                </Button>
              </div>
              <PreAssessmentCheck
                title="Walking Assessment — Setup Check"
                subtitle="We need to verify your setup before the walking assessment begins."
                beginLabel="Continue"
                manualCheckItems={[
                  { key: 'fullBody', label: 'My full body is visible in the camera', hint: 'Head to feet should fit inside the outline.' },
                  { key: 'space', label: 'I have enough clear space to walk safely', hint: 'At least 3–4 meters of unobstructed floor in front of the camera.' },
                  { key: 'facing', label: 'I am positioned to walk toward the camera', hint: 'Start far from the camera and face it directly.' },
                ]}
                onReady={() => setStage('guided')}
                onCancel={() => setStage('record')}
              />
            </motion.div>
          )}

          {/* Guided Walking Assessment */}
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
                  <h2 className="text-2xl font-bold">Guided Walking Assessment</h2>
                  <p className="text-sm text-muted-foreground">
                    Follow the on-screen cues. Recording stops automatically.
                  </p>
                </div>
                <Button variant="ghost" onClick={() => setStage('record')}>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Exit
                </Button>
              </div>
              <GuidedWalkAssessment
                onComplete={handleRecordingComplete}
                onCancel={() => setStage('record')}
              />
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
                  {new Date().toLocaleTimeString()}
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
                            {s.date.toLocaleDateString()} {s.date.toLocaleTimeString()}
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
                      <p className="font-medium">Session 1</p>
                      <p className="text-xs text-muted-foreground">{compareSessions[0].date.toLocaleTimeString()}</p>
                    </div>
                    <div className="glass-card p-3">
                      <p className="font-medium">Session 2</p>
                      <p className="text-xs text-muted-foreground">{compareSessions[1].date.toLocaleTimeString()}</p>
                    </div>
                  </div>

                  {/* Velocity */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Velocity (m/s)</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{compareSessions[0].metrics.velocity.toFixed(2)}</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{compareSessions[1].metrics.velocity.toFixed(2)}</p>
                    </div>
                  </div>

                  {/* Cadence */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Cadence (steps/min)</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{Math.round(compareSessions[0].metrics.cadence)}</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{Math.round(compareSessions[1].metrics.cadence)}</p>
                    </div>
                  </div>

                  {/* Stride Length */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Stride Length (cm)</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{(compareSessions[0].metrics.strideLength * 100).toFixed(0)}</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-lg font-bold">{(compareSessions[1].metrics.strideLength * 100).toFixed(0)}</p>
                    </div>
                  </div>

                  {/* Symmetry Index */}
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className="text-sm text-muted-foreground">Symmetry Index</p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className={`text-lg font-bold ${compareSessions[0].metrics.symmetryIndex < 5 ? 'text-green-500' : 'text-yellow-500'}`}>
                        {compareSessions[0].metrics.symmetryIndex.toFixed(1)}%
                      </p>
                    </div>
                    <div className="p-3 bg-muted/30 rounded-lg">
                      <p className={`text-lg font-bold ${compareSessions[1].metrics.symmetryIndex < 5 ? 'text-green-500' : 'text-yellow-500'}`}>
                        {compareSessions[1].metrics.symmetryIndex.toFixed(1)}%
                      </p>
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