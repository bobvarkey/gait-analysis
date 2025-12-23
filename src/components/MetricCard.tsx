import React from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown, Minus, Info } from 'lucide-react';
import { GaitMetrics, REFERENCE_RANGES, getMetricStatus } from '@/lib/gaitAnalysis';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface MetricCardProps {
  label: string;
  value: number;
  unit: string;
  referenceRange?: { min: number; max: number };
  delay?: number;
  comparison?: number;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  unit,
  referenceRange,
  delay = 0,
  comparison,
}) => {
  const status = referenceRange ? getMetricStatus(value, referenceRange) : 'normal';
  
  const statusColors = {
    normal: 'text-success',
    low: 'text-warning',
    high: 'text-destructive',
  };

  const statusIcons = {
    normal: <Minus className="h-4 w-4" />,
    low: <TrendingDown className="h-4 w-4" />,
    high: <TrendingUp className="h-4 w-4" />,
  };

  const getPercentage = () => {
    if (!referenceRange) return 50;
    const range = referenceRange.max - referenceRange.min;
    const normalizedValue = ((value - referenceRange.min) / range) * 100;
    return Math.max(0, Math.min(100, normalizedValue));
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: delay * 0.1 }}
      className="metric-card"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{label}</span>
          {referenceRange && (
            <Tooltip>
              <TooltipTrigger>
                <Info className="h-3 w-3 text-muted-foreground/50" />
              </TooltipTrigger>
              <TooltipContent>
                <p>Normal range: {referenceRange.min} - {referenceRange.max} {unit}</p>
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className={`flex items-center gap-1 ${statusColors[status]}`}>
          {statusIcons[status]}
        </div>
      </div>

      <div className="flex items-baseline gap-2 mb-3">
        <span className="text-3xl font-bold font-mono text-gradient">
          {value.toFixed(value % 1 === 0 ? 0 : 2)}
        </span>
        <span className="text-sm text-muted-foreground">{unit}</span>
      </div>

      {/* Progress Bar with Reference Range */}
      {referenceRange && (
        <div className="relative">
          <div className="metric-bar">
            <div
              className="metric-bar-fill"
              style={{ width: `${getPercentage()}%` }}
            />
          </div>
          {/* Reference range indicators */}
          <div
            className="range-indicator"
            style={{ left: '0%' }}
            title={`Min: ${referenceRange.min}`}
          />
          <div
            className="range-indicator"
            style={{ left: '100%' }}
            title={`Max: ${referenceRange.max}`}
          />
        </div>
      )}

      {/* Comparison with previous */}
      {comparison !== undefined && comparison !== 0 && (
        <div className="mt-2 flex items-center gap-1 text-xs">
          {comparison > 0 ? (
            <>
              <TrendingUp className="h-3 w-3 text-success" />
              <span className="text-success">+{comparison.toFixed(1)}%</span>
            </>
          ) : (
            <>
              <TrendingDown className="h-3 w-3 text-warning" />
              <span className="text-warning">{comparison.toFixed(1)}%</span>
            </>
          )}
          <span className="text-muted-foreground">vs last</span>
        </div>
      )}
    </motion.div>
  );
};

interface GaitMetricsDisplayProps {
  metrics: GaitMetrics;
  previousMetrics?: GaitMetrics;
}

export const GaitMetricsDisplay: React.FC<GaitMetricsDisplayProps> = ({
  metrics,
  previousMetrics,
}) => {
  const calculateChange = (current: number, previous?: number) => {
    if (!previous || previous === 0) return undefined;
    return ((current - previous) / previous) * 100;
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
      <MetricCard
        label="Walking Speed"
        value={metrics.walkingSpeed}
        unit="m/s"
        referenceRange={REFERENCE_RANGES.walkingSpeed}
        delay={0}
        comparison={calculateChange(metrics.walkingSpeed, previousMetrics?.walkingSpeed)}
      />
      <MetricCard
        label="Step Length"
        value={metrics.stepLength}
        unit="cm"
        referenceRange={REFERENCE_RANGES.stepLength}
        delay={1}
        comparison={calculateChange(metrics.stepLength, previousMetrics?.stepLength)}
      />
      <MetricCard
        label="Stride Length"
        value={metrics.strideLength}
        unit="cm"
        referenceRange={REFERENCE_RANGES.strideLength}
        delay={2}
        comparison={calculateChange(metrics.strideLength, previousMetrics?.strideLength)}
      />
      <MetricCard
        label="Cadence"
        value={metrics.cadence}
        unit="steps/min"
        referenceRange={REFERENCE_RANGES.cadence}
        delay={3}
        comparison={calculateChange(metrics.cadence, previousMetrics?.cadence)}
      />
      <MetricCard
        label="Balance Score"
        value={metrics.balanceScore}
        unit="%"
        referenceRange={REFERENCE_RANGES.balanceScore}
        delay={4}
        comparison={calculateChange(metrics.balanceScore, previousMetrics?.balanceScore)}
      />
      <MetricCard
        label="Stance Phase"
        value={metrics.stancePhaseDuration}
        unit="%"
        referenceRange={REFERENCE_RANGES.stancePhaseDuration}
        delay={5}
        comparison={calculateChange(metrics.stancePhaseDuration, previousMetrics?.stancePhaseDuration)}
      />
    </div>
  );
};
