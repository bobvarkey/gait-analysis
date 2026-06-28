import React from 'react';
import { motion } from 'framer-motion';
import { Calendar, Clock, ArrowRight, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { GaitMetrics, REFERENCE_RANGES } from '@/lib/gaitAnalysis';
import { Button } from '@/components/ui/button';

export interface AnalysisSession {
  id: string;
  date: Date;
  metrics: GaitMetrics;
  type: 'gait' | 'hand';
}

interface ComparisonModeProps {
  sessions: AnalysisSession[];
  onSelectSessions: (session1: AnalysisSession, session2: AnalysisSession) => void;
  selectedSessions: [AnalysisSession | null, AnalysisSession | null];
}

export const ComparisonMode: React.FC<ComparisonModeProps> = ({
  sessions,
  onSelectSessions,
  selectedSessions,
}) => {
  const [session1, session2] = selectedSessions;

  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  const calculateChange = (current: number, previous: number) => {
    if (previous === 0) return 0;
    return ((current - previous) / previous) * 100;
  };

  const getChangeIcon = (change: number) => {
    if (change > 2) return <TrendingUp className="h-4 w-4 text-success" />;
    if (change < -2) return <TrendingDown className="h-4 w-4 text-destructive" />;
    return <Minus className="h-4 w-4 text-muted-foreground" />;
  };

  const getChangeColor = (change: number, isPositiveGood: boolean = true) => {
    const isGood = isPositiveGood ? change > 0 : change < 0;
    if (Math.abs(change) < 2) return 'text-muted-foreground';
    return isGood ? 'text-success' : 'text-destructive';
  };

  const metricLabels: Record<keyof GaitMetrics, { label: string; positiveIsGood: boolean }> = {
    walkingSpeed: { label: 'Walking Speed', positiveIsGood: true },
    stepLength: { label: 'Step Length', positiveIsGood: true },
    strideLength: { label: 'Stride Length', positiveIsGood: true },
    cadence: { label: 'Cadence', positiveIsGood: true },
    balanceScore: { label: 'Balance Score', positiveIsGood: true },
    stancePhaseDuration: { label: 'Stance Phase', positiveIsGood: true },
    leftStancePhase: { label: 'Left Stance', positiveIsGood: true },
    rightStancePhase: { label: 'Right Stance', positiveIsGood: true },
    symmetryIndex: { label: 'Symmetry Index', positiveIsGood: false },
  };

  if (sessions.length < 2) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="glass-card p-8 text-center"
      >
        <div className="text-4xl mb-4">📊</div>
        <h3 className="text-lg font-semibold mb-2">Comparison Mode</h3>
        <p className="text-muted-foreground">
          Complete at least 2 analysis sessions to compare results over time.
        </p>
        <p className="text-sm text-muted-foreground mt-2">
          Current sessions: {sessions.length}
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      {/* Session Selector */}
      <div className="glass-card p-4">
        <h3 className="text-lg font-semibold mb-4">Select Sessions to Compare</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessions.slice(-6).map((session, idx) => (
            <motion.button
              key={session.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              onClick={() => {
                if (!session1) {
                  onSelectSessions(session, session2!);
                } else if (!session2 || session1.id === session.id) {
                  onSelectSessions(session1, session);
                } else {
                  onSelectSessions(session, null as unknown as AnalysisSession);
                }
              }}
              className={`p-4 rounded-lg border text-left transition-all ${
                session1?.id === session.id || session2?.id === session.id
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-muted/30 hover:border-primary/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{formatDate(session.date)}</span>
                </div>
                {(session1?.id === session.id || session2?.id === session.id) && (
                  <span className="text-xs px-2 py-1 bg-primary text-primary-foreground rounded">
                    {session1?.id === session.id ? 'Session 1' : 'Session 2'}
                  </span>
                )}
              </div>
              <div className="mt-2 text-sm text-muted-foreground">
                Speed: {session.metrics.walkingSpeed} m/s | Balance: {session.metrics.balanceScore}%
              </div>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Comparison Table */}
      {session1 && session2 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card overflow-hidden"
        >
          <div className="p-4 border-b border-border">
            <h3 className="text-lg font-semibold">Comparison Results</h3>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left p-4 text-sm font-medium">Metric</th>
                  <th className="text-center p-4 text-sm font-medium">
                    <div className="flex items-center justify-center gap-2">
                      <Clock className="h-4 w-4" />
                      {formatDate(session1.date)}
                    </div>
                  </th>
                  <th className="text-center p-4 text-sm font-medium">
                    <ArrowRight className="h-4 w-4 mx-auto" />
                  </th>
                  <th className="text-center p-4 text-sm font-medium">
                    <div className="flex items-center justify-center gap-2">
                      <Clock className="h-4 w-4" />
                      {formatDate(session2.date)}
                    </div>
                  </th>
                  <th className="text-center p-4 text-sm font-medium">Change</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(metricLabels) as Array<keyof GaitMetrics>).map((key) => {
                  const val1 = session1.metrics[key];
                  const val2 = session2.metrics[key];
                  const change = calculateChange(val2, val1);
                  const { label, positiveIsGood } = metricLabels[key];

                  return (
                    <tr key={key} className="border-b border-border/50 hover:bg-muted/20">
                      <td className="p-4 text-sm">{label}</td>
                      <td className="p-4 text-center font-mono">{val1.toFixed(2)}</td>
                      <td className="p-4 text-center">
                        {getChangeIcon(positiveIsGood ? change : -change)}
                      </td>
                      <td className="p-4 text-center font-mono">{val2.toFixed(2)}</td>
                      <td className={`p-4 text-center font-mono ${getChangeColor(change, positiveIsGood)}`}>
                        {change > 0 ? '+' : ''}{change.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};
