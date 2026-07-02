import React, { useMemo } from 'react';
import { Activity, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { MovementResult } from './GuidedAssessment';

interface Props {
  results: MovementResult[];
}

export const GuidedAssessmentSummary: React.FC<Props> = React.memo(({ results }) => {
  const overall = useMemo(() => {
    if (!results.length) return null;
    const avg = (nums: number[]) => nums.reduce((a, b) => a + b, 0) / nums.length;
    return {
      avgROM: avg(results.map(r => r.metrics.rangeOfMotionDeg)),
      avgSymmetry: avg(results.map(r => r.metrics.symmetryPct)),
      avgSmoothness: avg(results.map(r => r.metrics.smoothnessPct)),
      totalAbnormalities: results.reduce((n, r) => n + r.metrics.abnormalities.length, 0),
    };
  }, [results]);

  if (!results.length || !overall) return null;

  return (
    <div className="space-y-6 mt-6">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-gradient">Assessment Summary</h2>
        <p className="text-muted-foreground text-sm">Per-movement results and overall trends</p>
      </div>

      {/* Overall */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-card p-4 text-center">
          <p className="text-2xl font-bold text-primary">{overall.avgROM.toFixed(0)}°</p>
          <p className="text-xs text-muted-foreground">Avg. Range of Motion</p>
        </div>
        <div className="glass-card p-4 text-center">
          <p className="text-2xl font-bold text-primary">{overall.avgSymmetry.toFixed(0)}%</p>
          <p className="text-xs text-muted-foreground">Avg. Symmetry</p>
        </div>
        <div className="glass-card p-4 text-center">
          <p className="text-2xl font-bold text-primary">{overall.avgSmoothness.toFixed(0)}%</p>
          <p className="text-xs text-muted-foreground">Avg. Smoothness</p>
        </div>
        <div className="glass-card p-4 text-center">
          <p className={`text-2xl font-bold ${overall.totalAbnormalities === 0 ? 'text-green-500' : 'text-yellow-500'}`}>
            {overall.totalAbnormalities}
          </p>
          <p className="text-xs text-muted-foreground">Flags Detected</p>
        </div>
      </div>

      {/* Per-movement */}
      <div className="space-y-3">
        {results.map((r, i) => (
          <div key={r.movement.id + i} className="glass-card p-4">
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Activity className="h-4 w-4 text-primary" />
                  <h3 className="font-semibold">{r.movement.name}</h3>
                </div>
                <p className="text-xs text-muted-foreground">Target joint: {r.movement.targetJoint}</p>
              </div>
              {r.metrics.abnormalities.length === 0 ? (
                <span className="flex items-center gap-1 text-xs text-green-500">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Normal
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-yellow-500">
                  <AlertTriangle className="h-3.5 w-3.5" /> {r.metrics.abnormalities.length} flag(s)
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
              <div className="p-2 bg-muted/30 rounded">
                <p className="text-xs text-muted-foreground">Peak Angle</p>
                <p className="font-semibold">{r.metrics.peakAngleDeg.toFixed(0)}°</p>
              </div>
              <div className="p-2 bg-muted/30 rounded">
                <p className="text-xs text-muted-foreground">Range of Motion</p>
                <p className="font-semibold">{r.metrics.rangeOfMotionDeg.toFixed(0)}°</p>
              </div>
              <div className="p-2 bg-muted/30 rounded">
                <p className="text-xs text-muted-foreground">Symmetry</p>
                <p className="font-semibold">{r.metrics.symmetryPct.toFixed(0)}%</p>
              </div>
              <div className="p-2 bg-muted/30 rounded">
                <p className="text-xs text-muted-foreground">Smoothness</p>
                <p className="font-semibold">{r.metrics.smoothnessPct.toFixed(0)}%</p>
              </div>
            </div>

            {r.metrics.abnormalities.length > 0 && (
              <ul className="text-sm text-yellow-600/90 space-y-1">
                {r.metrics.abnormalities.map((a, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            )}

            <video
              src={r.videoUrl}
              controls
              className="mt-3 w-full rounded-lg max-h-64 bg-black"
            />
          </div>
        ))}
      </div>
    </div>
  );
});

GuidedAssessmentSummary.displayName = 'GuidedAssessmentSummary';
