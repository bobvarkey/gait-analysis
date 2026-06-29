import { useState, useEffect, useCallback } from 'react';
import { AnalysisRecord, localStorage } from '../services/localStorage';
import { Play, Trash2, Clock, User, Activity } from 'lucide-react';

interface SessionSelectorProps {
  onSelectSession: (session: AnalysisRecord) => void;
  selectedSessionId?: string;
}

export default function SessionSelector({ onSelectSession, selectedSessionId }: SessionSelectorProps) {
  const [sessions, setSessions] = useState<AnalysisRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const allSessions = await localStorage.getAllAnalyses();
      // Sort by most recent first
      const sorted = allSessions.sort((a, b) => 
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setSessions(sorted);
    } catch (err) {
      console.error('Failed to load sessions:', err);
      setError('Failed to load saved sessions. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleDeleteSession = async (sessionId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    
    if (!confirm('Are you sure you want to delete this session?')) return;
    
    try {
      await localStorage.deleteAnalysis(sessionId);
      setSessions(sessions.filter(s => s.id !== sessionId));
    } catch (err) {
      console.error('Failed to delete session:', err);
      alert('Failed to delete session.');
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, { 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getMetricNumber = (value: unknown, nestedKey?: string) => {
    if (typeof value === 'number') return value;
    if (value && typeof value === 'object' && nestedKey && nestedKey in value) {
      const nested = (value as Record<string, unknown>)[nestedKey];
      return typeof nested === 'number' ? nested : undefined;
    }
    return undefined;
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Saved Sessions</h3>
        <div className="flex items-center justify-center py-8">
          <div className="w-8 h-8 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Saved Sessions</h3>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-700">{error}</p>
          <button
            onClick={loadSessions}
            className="mt-2 text-red-600 hover:text-red-700 font-medium"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Saved Sessions</h3>
        <div className="text-center py-8">
          <Activity className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No saved sessions yet</p>
          <p className="text-gray-400 text-sm mt-1">
            Record a new session to see it here
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">
        Saved Sessions ({sessions.length})
      </h3>
      <div className="space-y-3 max-h-[400px] overflow-y-auto">
        {sessions.map((session) => (
          <button
            key={session.id}
            onClick={() => onSelectSession(session)}
            className={`w-full text-left p-4 rounded-lg border transition-all ${
              selectedSessionId === session.id
                ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/20'
                : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                  <Clock className="w-4 h-4 text-gray-400" />
                  {formatDate(session.createdAt)}
                </div>
                <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                  <span className="flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5" />
                    {session.frameCount} frames
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDuration(session.recordingDuration)}
                  </span>
                  <span className="text-xs bg-gray-100 px-2 py-0.5 rounded">
                    {session.fps.toFixed(0)} FPS
                  </span>
                </div>
                {session.gaitMetrics && (
                  <div className="mt-2 text-xs text-gray-400">
                    Stride: {getMetricNumber(session.gaitMetrics.strideLength, 'average')?.toFixed(2) || 'N/A'}m · 
                    Cadence: {getMetricNumber(session.gaitMetrics.cadence, 'spm')?.toFixed(0) || 'N/A'} steps/min
                  </div>
                )}
              </div>
              <button
                onClick={(e) => handleDeleteSession(session.id, e)}
                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                title="Delete session"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}