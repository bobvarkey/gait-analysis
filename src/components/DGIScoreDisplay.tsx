import React from 'react';
import { motion } from 'framer-motion';
import { DGIScores, getDGIInterpretation } from '@/lib/gaitAnalysis';
import { AlertCircle, CheckCircle, AlertTriangle } from 'lucide-react';

interface DGIScoreDisplayProps {
  scores: DGIScores;
}

export const DGIScoreDisplay: React.FC<DGIScoreDisplayProps> = ({ scores }) => {
  const interpretation = getDGIInterpretation(scores.totalScore);
  
  const levelColors = {
    normal: 'bg-success/20 text-success border-success/30',
    moderate: 'bg-warning/20 text-warning border-warning/30',
    severe: 'bg-destructive/20 text-destructive border-destructive/30',
  };

  const levelIcons = {
    normal: <CheckCircle className="h-5 w-5" />,
    moderate: <AlertTriangle className="h-5 w-5" />,
    severe: <AlertCircle className="h-5 w-5" />,
  };

  const scoreItems = [
    { label: 'Level Walking', score: scores.levelWalking, description: 'Steady gait on level surface' },
    { label: 'Speed Changes', score: scores.speedChanges, description: 'Ability to change walking pace' },
    { label: 'Horizontal Head Turns', score: scores.horizontalHeadTurns, description: 'Balance during head rotation' },
    { label: 'Vertical Head Turns', score: scores.verticalHeadTurns, description: 'Balance looking up/down' },
  ];

  const circumference = 2 * Math.PI * 40;
  const scorePercentage = (scores.totalScore / 12) * 100;
  const strokeDashoffset = circumference - (scorePercentage / 100) * circumference;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card p-6"
    >
      <div className="flex items-start justify-between mb-6">
        <div>
          <h3 className="text-lg font-semibold mb-1">Dynamic Gait Index (4-Item)</h3>
          <p className="text-sm text-muted-foreground">Clinical balance assessment</p>
        </div>
        
        {/* Score Ring */}
        <div className="score-ring">
          <svg width="96" height="96" viewBox="0 0 100 100">
            <circle
              className="score-ring-bg"
              cx="50"
              cy="50"
              r="40"
            />
            <circle
              className="score-ring-fill"
              cx="50"
              cy="50"
              r="40"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{
                stroke: interpretation.level === 'normal' 
                  ? 'hsl(var(--success))' 
                  : interpretation.level === 'moderate'
                    ? 'hsl(var(--warning))'
                    : 'hsl(var(--destructive))',
              }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold">{scores.totalScore}</span>
            <span className="text-xs text-muted-foreground">/12</span>
          </div>
        </div>
      </div>

      {/* Interpretation */}
      <div className={`flex items-center gap-3 p-3 rounded-lg border mb-6 ${levelColors[interpretation.level]}`}>
        {levelIcons[interpretation.level]}
        <p className="text-sm">{interpretation.description}</p>
      </div>

      {/* Score Breakdown */}
      <div className="space-y-3">
        {scoreItems.map((item, index) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.1 }}
            className="flex items-center justify-between p-3 bg-muted/30 rounded-lg"
          >
            <div>
              <p className="text-sm font-medium">{item.label}</p>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
            <div className="flex items-center gap-2">
              {[0, 1, 2, 3].map((val) => (
                <div
                  key={val}
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium transition-colors ${
                    val === item.score
                      ? 'bg-primary text-primary-foreground'
                      : val < item.score
                        ? 'bg-primary/30 text-primary'
                        : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {val}
                </div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Scoring Guide */}
      <div className="mt-6 pt-4 border-t border-border">
        <p className="text-xs text-muted-foreground">
          <strong>Scoring:</strong> 0 = Severe impairment, 1 = Moderate impairment, 
          2 = Mild impairment, 3 = Normal. Total ≥10 indicates normal function.
        </p>
      </div>
    </motion.div>
  );
};
