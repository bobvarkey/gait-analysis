import React from 'react';
import { motion } from 'framer-motion';
import { MovementMetrics, getMovementInterpretation, MOVEMENT_REFERENCE_RANGES } from '@/lib/movementAnalysis';
import { MetricCard } from './MetricCard';
import { Activity, Waves, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from 'recharts';

interface MovementMetricsDisplayProps {
  metrics: MovementMetrics;
}

export const MovementMetricsDisplay: React.FC<MovementMetricsDisplayProps> = ({ metrics }) => {
  const interpretation = getMovementInterpretation(metrics);

  const statusColors = {
    normal: 'bg-success/20 text-success border-success/30',
    attention: 'bg-warning/20 text-warning border-warning/30',
    concern: 'bg-destructive/20 text-destructive border-destructive/30',
  };

  const statusIcons = {
    normal: <CheckCircle className="h-5 w-5" />,
    attention: <AlertTriangle className="h-5 w-5" />,
    concern: <XCircle className="h-5 w-5" />,
  };

  const cogwheelingColors = {
    none: 'bg-success/20 text-success',
    mild: 'bg-warning/20 text-warning',
    moderate: 'bg-warning/30 text-warning',
    severe: 'bg-destructive/20 text-destructive',
  };

  // Prepare velocity chart data
  const velocityData = metrics.velocityProfile.map((v, i) => ({
    index: i,
    velocity: v,
  }));

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`flex items-start gap-3 p-4 rounded-lg border ${statusColors[interpretation.status]}`}
      >
        {statusIcons[interpretation.status]}
        <div>
          <p className="font-medium">{interpretation.summary}</p>
          <ul className="mt-2 space-y-1">
            {interpretation.recommendations.map((rec, i) => (
              <li key={i} className="text-sm opacity-80">• {rec}</li>
            ))}
          </ul>
        </div>
      </motion.div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <MetricCard
          label="Left Hand Amplitude"
          value={metrics.leftHandAmplitude}
          unit="px"
          referenceRange={MOVEMENT_REFERENCE_RANGES.amplitude}
          delay={0}
        />
        <MetricCard
          label="Right Hand Amplitude"
          value={metrics.rightHandAmplitude}
          unit="px"
          referenceRange={MOVEMENT_REFERENCE_RANGES.amplitude}
          delay={1}
        />
        <MetricCard
          label="Left Hand Frequency"
          value={metrics.leftHandFrequency}
          unit="Hz"
          referenceRange={MOVEMENT_REFERENCE_RANGES.frequency}
          delay={2}
        />
        <MetricCard
          label="Right Hand Frequency"
          value={metrics.rightHandFrequency}
          unit="Hz"
          referenceRange={MOVEMENT_REFERENCE_RANGES.frequency}
          delay={3}
        />
        <MetricCard
          label="Smoothness Score"
          value={metrics.smoothnessScore}
          unit="%"
          referenceRange={MOVEMENT_REFERENCE_RANGES.smoothness}
          delay={4}
        />
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="metric-card"
        >
          <span className="text-sm text-muted-foreground">Movement Pattern</span>
          <div className="flex items-center gap-2 mt-2">
            <Waves className="h-5 w-5 text-primary" />
            <span className="text-xl font-semibold capitalize">{metrics.movementPattern}</span>
          </div>
        </motion.div>
      </div>

      {/* Cogwheeling Detection */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="glass-card p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-semibold">Cogwheeling Analysis</h3>
          </div>
          <div className={`px-3 py-1 rounded-full text-sm font-medium ${cogwheelingColors[metrics.cogwheelingIntensity]}`}>
            {metrics.cogwheelingIntensity === 'none' ? 'Not Detected' : `${metrics.cogwheelingIntensity.charAt(0).toUpperCase() + metrics.cogwheelingIntensity.slice(1)} Detected`}
          </div>
        </div>

        <p className="text-sm text-muted-foreground mb-4">
          Cogwheeling is characterized by jerky, ratchet-like movements instead of smooth motion. 
          This can be an indicator of certain neurological conditions.
        </p>

        <div className="grid grid-cols-3 gap-4 text-center">
          <div className="p-3 bg-muted/30 rounded-lg">
            <p className="text-2xl font-bold text-gradient">{metrics.cogwheelingDetected ? 'Yes' : 'No'}</p>
            <p className="text-xs text-muted-foreground">Detected</p>
          </div>
          <div className="p-3 bg-muted/30 rounded-lg">
            <p className="text-2xl font-bold capitalize">{metrics.cogwheelingIntensity}</p>
            <p className="text-xs text-muted-foreground">Intensity</p>
          </div>
          <div className="p-3 bg-muted/30 rounded-lg">
            <p className="text-2xl font-bold">{metrics.smoothnessScore}%</p>
            <p className="text-xs text-muted-foreground">Smoothness</p>
          </div>
        </div>
      </motion.div>

      {/* Velocity Profile Chart */}
      {velocityData.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
          className="glass-card p-6"
        >
          <h3 className="text-lg font-semibold mb-4">Velocity Profile</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={velocityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis 
                  dataKey="index" 
                  stroke="hsl(var(--muted-foreground))"
                  tick={{ fontSize: 10 }}
                />
                <YAxis 
                  stroke="hsl(var(--muted-foreground))"
                  tick={{ fontSize: 10 }}
                />
                <Line
                  type="monotone"
                  dataKey="velocity"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            A smooth curve indicates normal movement. Frequent oscillations may indicate cogwheeling.
          </p>
        </motion.div>
      )}
    </div>
  );
};
