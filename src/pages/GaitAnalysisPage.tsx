import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Footprints, Upload, RotateCcw, Scissors, BarChart3, History, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { VideoRecorder } from '@/components/VideoRecorder';
import { VideoTrimmer } from '@/components/VideoTrimmer';
import { VideoAnalyzer } from '@/components/VideoAnalyzer';
import { GaitMetricsDisplay } from '@/components/MetricCard';
import { DGIScoreDisplay } from '@/components/DGIScoreDisplay';
import { ComparisonMode, AnalysisSession } from '@/components/ComparisonMode';
import { analyzeGait, calculateDGI, GaitMetrics, DGIScores } from '@/lib/gaitAnalysis';
import { GaitFrame } from '@/lib/poseDetection';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type Stage = 'record' | 'trim' | 'analyze' | 'results' | 'compare';

export const GaitAnalysisPage: React.FC = () => {
  const [stage, setStage] = useState<Stage>('record');
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [gaitMetrics, setGaitMetrics] = useState<GaitMetrics | null>(null);
  const [dgiScores, setDgiScores] = useState<DGIScores | null>(null);
  const [sessions, setSessions] = useState<AnalysisSession[]>([]);
  const [selectedSessions, setSelectedSessions] = useState<[AnalysisSession | null, AnalysisSession | null]>([null, null]);

  const handleSelectSessions = (session1: AnalysisSession, session2: AnalysisSession) => {
    setSelectedSessions([session1, session2]);
  };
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

  const handleAnalysisComplete = useCallback((frames: (GaitFrame | any)[], duration: number) => {
    const gaitFrames = frames as GaitFrame[];
    const metrics = analyzeGait(gaitFrames, 500, duration);
    const dgi = calculateDGI(metrics, gaitFrames);
    
    setGaitMetrics(metrics);
    setDgiScores(dgi);
    setIsAnalyzing(false);
    
    // Save session
    const newSession: AnalysisSession = {
      id: Date.now().toString(),
      date: new Date(),
      metrics,
      type: 'gait',
    };
    setSessions(prev => [...prev, newSession]);
    
    setStage('results');
  }, []);

  const handleReset = useCallback(() => {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    setVideoBlob(null);
    setVideoUrl('');
    setGaitMetrics(null);
    setDgiScores(null);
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
              <Footprints className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Gait & Balance Analysis</h1>
              <p className="text-xs text-muted-foreground">Powered by MoveNet AI</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {stage === 'results' && sessions.length >= 2 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStage('compare')}
              >
                <History className="h-4 w-4 mr-2" />
                Compare Sessions
              </Button>
            )}
            {(stage === 'results' || stage === 'compare') && (
              <Button onClick={handleReset} size="sm">
                <RotateCcw className="h-4 w-4 mr-2" />
                New Analysis
              </Button>
            )}
          </div>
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
                <h2 className="text-2xl font-bold mb-2">Capture Walking Video</h2>
                <p className="text-muted-foreground">
                  Record 10-15 seconds of walking for accurate analysis
                </p>
              </div>

              <VideoRecorder
                onRecordingComplete={handleRecordingComplete}
                isAnalyzing={isAnalyzing}
                mode="gait"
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
                <h2 className="text-2xl font-bold mb-2">Analyzing Gait Pattern</h2>
                <p className="text-muted-foreground">
                  Processing video with pose estimation...
                </p>
              </div>

              <VideoAnalyzer
                videoUrl={videoUrl}
                mode="gait"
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
          {stage === 'results' && gaitMetrics && dgiScores && (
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
                  Review your gait metrics and dynamic balance assessment
                </p>
              </div>

              <Tabs defaultValue="metrics" className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-6">
                  <TabsTrigger value="metrics" className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4" />
                    Gait Metrics
                  </TabsTrigger>
                  <TabsTrigger value="dgi" className="flex items-center gap-2">
                    <Footprints className="h-4 w-4" />
                    DGI Score
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="metrics">
                  <GaitMetricsDisplay
                    metrics={gaitMetrics}
                    previousMetrics={sessions.length > 1 ? sessions[sessions.length - 2].metrics : undefined}
                  />
                </TabsContent>

                <TabsContent value="dgi">
                  <DGIScoreDisplay scores={dgiScores} />
                </TabsContent>
              </Tabs>

              {/* Symmetry Analysis */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="glass-card p-6"
              >
                <h3 className="text-lg font-semibold mb-4">Gait Symmetry</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-4 bg-muted/30 rounded-lg">
                    <p className="text-2xl font-bold">{gaitMetrics.leftStancePhase}%</p>
                    <p className="text-sm text-muted-foreground">Left Stance Phase</p>
                  </div>
                  <div className="text-center p-4 bg-muted/30 rounded-lg">
                    <p className="text-2xl font-bold">{gaitMetrics.rightStancePhase}%</p>
                    <p className="text-sm text-muted-foreground">Right Stance Phase</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <span className="text-sm text-muted-foreground">Asymmetry Index:</span>
                  <span className={`font-mono font-bold ${
                    gaitMetrics.symmetryIndex < 5 ? 'text-success' : 
                    gaitMetrics.symmetryIndex < 10 ? 'text-warning' : 'text-destructive'
                  }`}>
                    {gaitMetrics.symmetryIndex}%
                  </span>
                </div>
              </motion.div>
            </motion.div>
          )}

          {/* Comparison Stage */}
          {stage === 'compare' && (
            <motion.div
              key="compare"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <Button
                variant="ghost"
                onClick={() => setStage('results')}
                className="mb-4"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Results
              </Button>
              
              <ComparisonMode
                sessions={sessions}
                onSelectSessions={handleSelectSessions}
                selectedSessions={selectedSessions}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};
