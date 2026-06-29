import { Activity, Footprints, Clock, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { GaitMetrics3D } from '../services/mediapipeProcessor';

interface GaitMetrics {
  cadence?: number; // steps per minute
  stepCount?: number;
  symmetry?: number; // percentage 0-100
  strideLength?: number;
  stepWidth?: number;
  velocity?: number;
}

interface GaitMetricsSummaryProps {
  metrics: GaitMetrics | GaitMetrics3D | null;
  duration: number;
  isLoading?: boolean;
}

const readNumber = (value: unknown, nestedKey?: string): number | undefined => {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object' && nestedKey && nestedKey in value) {
    const nested = (value as Record<string, unknown>)[nestedKey];
    return typeof nested === 'number' ? nested : undefined;
  }
  return undefined;
};

export default function GaitMetricsSummary({ metrics, duration, isLoading }: GaitMetricsSummaryProps) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Gait Metrics</h3>
        <div className="flex items-center justify-center py-8">
          <div className="w-8 h-8 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Gait Metrics</h3>
        <div className="text-center py-8">
          <Activity className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No metrics available</p>
          <p className="text-gray-400 text-sm mt-1">
            Record a session to see gait metrics
          </p>
        </div>
      </div>
    );
  }

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  const getSymmetryIndicator = (symmetry: number | undefined) => {
    if (!symmetry) return { icon: Minus, color: 'text-gray-400', label: 'N/A' };
    if (symmetry >= 90) return { icon: TrendingUp, color: 'text-green-600', label: 'Good' };
    if (symmetry >= 70) return { icon: Minus, color: 'text-yellow-600', label: 'Fair' };
    return { icon: TrendingDown, color: 'text-red-600', label: 'Needs attention' };
  };

  const normalized: GaitMetrics = {
    cadence: readNumber((metrics as Record<string, unknown>).cadence, 'spm'),
    stepCount: readNumber((metrics as Record<string, unknown>).stepCount) ?? readNumber((metrics as Record<string, unknown>).cadence, 'estimatedSteps'),
    symmetry: readNumber((metrics as Record<string, unknown>).symmetry),
    strideLength: readNumber((metrics as Record<string, unknown>).strideLength, 'average'),
    stepWidth: readNumber((metrics as Record<string, unknown>).stepWidth, 'average'),
    velocity: readNumber((metrics as Record<string, unknown>).velocity) ?? readNumber((metrics as Record<string, unknown>).gaitSpeed, 'average'),
  };

  const symmetryInfo = getSymmetryIndicator(normalized.symmetry);
  const SymmetryIcon = symmetryInfo.icon;

  const primaryMetrics = [
    {
      label: 'Cadence',
      value: normalized.cadence ? `${Math.round(normalized.cadence)}` : '--',
      unit: 'steps/min',
      icon: Activity,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
    },
    {
      label: 'Steps',
      value: normalized.stepCount ? `${Math.round(normalized.stepCount)}` : '--',
      unit: 'total',
      icon: Footprints,
      color: 'text-indigo-600',
      bgColor: 'bg-indigo-50',
    },
    {
      label: 'Symmetry',
      value: normalized.symmetry ? `${Math.round(normalized.symmetry)}%` : '--',
      unit: symmetryInfo.label,
      icon: SymmetryIcon,
      color: symmetryInfo.color,
      bgColor: symmetryInfo.color === 'text-green-600' ? 'bg-green-50' : 
               symmetryInfo.color === 'text-yellow-600' ? 'bg-yellow-50' : 
               symmetryInfo.color === 'text-red-600' ? 'bg-red-50' : 'bg-gray-50',
    },
    {
      label: 'Duration',
      value: formatDuration(duration),
      unit: '',
      icon: Clock,
      color: 'text-purple-600',
      bgColor: 'bg-purple-50',
    },
  ];

  const secondaryMetrics = [
    {
      label: 'Stride Length',
      value: normalized.strideLength ? `${normalized.strideLength.toFixed(2)} m` : '--',
    },
    {
      label: 'Step Width',
      value: normalized.stepWidth ? `${normalized.stepWidth.toFixed(2)} m` : '--',
    },
    {
      label: 'Velocity',
      value: normalized.velocity ? `${normalized.velocity.toFixed(2)} m/s` : '--',
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">Gait Metrics</h3>
      
      {/* Primary metrics grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {primaryMetrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <div
              key={metric.label}
              className={`${metric.bgColor} rounded-xl p-4 transition-transform hover:scale-105`}
            >
              <div className="flex items-center justify-between mb-2">
                <Icon className={`w-5 h-5 ${metric.color}`} />
                {metric.label === 'Symmetry' && normalized.symmetry && (
                  <span className={`text-xs font-medium ${metric.color}`}>
                    {metric.unit}
                  </span>
                )}
              </div>
              <div className={`text-2xl font-bold ${metric.color}`}>
                {metric.value}
              </div>
              <div className="text-xs text-gray-500 mt-1">
                {metric.label !== 'Symmetry' && metric.unit}
              </div>
              {metric.label === 'Duration' && metric.unit === '' && (
                <div className="text-xs text-gray-500 mt-1">recorded</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Secondary metrics */}
      <div className="border-t border-gray-100 pt-4">
        <h4 className="text-sm font-medium text-gray-500 mb-3">Detailed Metrics</h4>
        <div className="grid grid-cols-3 gap-4">
          {secondaryMetrics.map((metric) => (
            <div key={metric.label} className="text-center">
              <div className="text-lg font-semibold text-gray-900">{metric.value}</div>
              <div className="text-xs text-gray-500">{metric.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Interpretation */}
      {normalized.symmetry && (
        <div className={`mt-4 p-4 rounded-lg ${
          normalized.symmetry >= 90 ? 'bg-green-50 border border-green-200' :
          normalized.symmetry >= 70 ? 'bg-yellow-50 border border-yellow-200' :
          'bg-red-50 border border-red-200'
        }`}>
          <div className="flex items-start gap-2">
            <SymmetryIcon className={`w-5 h-5 mt-0.5 ${symmetryInfo.color}`} />
            <div>
              <p className={`text-sm font-medium ${
                normalized.symmetry >= 90 ? 'text-green-800' :
                normalized.symmetry >= 70 ? 'text-yellow-800' :
                'text-red-800'
              }`}>
                {normalized.symmetry >= 90 ? 'Excellent Symmetry' :
                 normalized.symmetry >= 70 ? 'Moderate Symmetry' :
                 'Asymmetry Detected'}
              </p>
              <p className={`text-xs mt-1 ${
                normalized.symmetry >= 90 ? 'text-green-600' :
                normalized.symmetry >= 70 ? 'text-yellow-600' :
                'text-red-600'
              }`}>
                {normalized.symmetry >= 90 ? 'Walking pattern shows good bilateral coordination.' :
                 normalized.symmetry >= 70 ? 'Some asymmetry in gait pattern may indicate compensatory movements.' :
                 'Significant asymmetry may warrant clinical evaluation.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}