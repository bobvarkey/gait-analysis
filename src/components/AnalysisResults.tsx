import { AnalysisResults as AnalysisResultsType } from '../types';
import { formatMetricValue, getMetricLabel } from '../utils/analysis';
import { TrendingUp, Activity, AlertCircle } from 'lucide-react';

interface AnalysisResultsProps {
  results: AnalysisResultsType;
  duration: number;
  type: 'gait' | 'hand';
}

export default function AnalysisResults({ results, duration, type }: AnalysisResultsProps) {
  const metrics = Object.entries(results).filter(([, value]) => value !== undefined);

  return (
    <div className="bg-white rounded-2xl shadow-xl p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center space-x-3">
          <Activity className="w-8 h-8 text-blue-600" />
          <h2 className="text-3xl font-bold text-gray-900">
            {type === 'gait' ? 'Gait Analysis Results' : 'Hand Movement Analysis Results'}
          </h2>
        </div>
        <div className="bg-blue-50 px-4 py-2 rounded-lg">
          <span className="text-blue-700 font-semibold">
            Duration: {Math.floor(duration / 60)}:{(duration % 60).toString().padStart(2, '0')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {metrics.map(([key, value]) => {
          const isAlert = key === 'tremor_detection' && value === true;

          return (
            <div
              key={key}
              className={`p-6 rounded-xl border-2 ${
                isAlert ? 'bg-red-50 border-red-200' : 'bg-gradient-to-br from-slate-50 to-blue-50 border-blue-100'
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">{getMetricLabel(key)}</span>
                {isAlert ? (
                  <AlertCircle className="w-5 h-5 text-red-600" />
                ) : (
                  <TrendingUp className="w-5 h-5 text-blue-600" />
                )}
              </div>
              <div className={`text-3xl font-bold ${isAlert ? 'text-red-700' : 'text-gray-900'}`}>
                {formatMetricValue(key, value as number | boolean)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-8 p-6 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Analysis Summary</h3>
        <p className="text-gray-700 leading-relaxed">
          {type === 'gait'
            ? 'The gait analysis has been completed successfully. The measurements show walking patterns including stride characteristics, timing parameters, and overall gait velocity. Compare these results with previous assessments to track progress over time.'
            : 'The hand movement analysis has been completed successfully. The measurements capture movement characteristics including frequency, amplitude, smoothness, and coordination. Monitor these metrics to track changes in motor function.'}
        </p>
      </div>
    </div>
  );
}
