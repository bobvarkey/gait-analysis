import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from './contexts/AuthContext';
import { useAuth } from './contexts/AuthContext';
import Auth from './components/Auth';
import PatientManager from './components/PatientManager';
import Index from "./pages/Index";
import { GaitAnalysisPage } from "./pages/GaitAnalysisPage";
import { HandAnalysisPage } from "./pages/HandAnalysisPage";
import GaitAnalysis from './pages/GaitAnalysis';
import HandAnalysis from './pages/HandAnalysis';
import IPhoneRecorder from './components/iPhoneRecorder';
import NotFound from "./pages/NotFound";
import ErrorBoundary from './components/ErrorBoundary';
import { Activity } from 'lucide-react';

// Loading fallback component
const LoadingFallback = () => (
  <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
    <div className="text-center">
      <div className="flex items-center justify-center mb-4">
        <Activity className="w-10 h-10 text-blue-600 mr-3 animate-pulse" />
        <h1 className="text-2xl font-bold text-gray-900">Movement Analysis</h1>
      </div>
      <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
      <p className="text-gray-600 mt-4">Loading...</p>
    </div>
  </div>
);
import { Patient } from './types';
import { Activity, Footprints, Hand, Smartphone, LogOut } from 'lucide-react';
import { useState } from 'react';

const queryClient = new QueryClient();

function AppContent() {
  const { user, loading, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<'gait' | 'hand' | 'iphone'>('gait');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Auth />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <nav className="bg-white shadow-lg border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Activity className="w-7 h-7 sm:w-8 sm:h-8 text-blue-600" />
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900">Movement Analysis</h1>
            </div>
            <button
              onClick={() => signOut()}
              className="flex items-center space-x-2 text-gray-500 hover:text-gray-700 transition-colors px-3 py-2 rounded-lg hover:bg-gray-100"
            >
              <LogOut className="w-5 h-5" />
              <span className="hidden sm:inline text-sm font-medium">Sign Out</span>
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
          <div className="lg:col-span-1">
            <PatientManager
              selectedPatient={selectedPatient}
              onSelectPatient={setSelectedPatient}
            />
          </div>

          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-xl shadow-lg p-2">
              <div className="flex space-x-2">
                <button
                  onClick={() => setActiveTab('gait')}
                  className={`flex-1 flex items-center justify-center space-x-1 sm:space-x-2 px-2 sm:px-6 py-3 sm:py-4 rounded-lg font-semibold transition-all text-sm sm:text-base ${
                    activeTab === 'gait'
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Footprints className="w-5 h-5 flex-shrink-0" />
                  <span>Gait</span>
                </button>
                <button
                  onClick={() => setActiveTab('hand')}
                  className={`flex-1 flex items-center justify-center space-x-1 sm:space-x-2 px-2 sm:px-6 py-3 sm:py-4 rounded-lg font-semibold transition-all text-sm sm:text-base ${
                    activeTab === 'hand'
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Hand className="w-5 h-5 flex-shrink-0" />
                  <span>Hand</span>
                </button>
                <button
                  onClick={() => setActiveTab('iphone')}
                  className={`flex-1 flex items-center justify-center space-x-1 sm:space-x-2 px-2 sm:px-6 py-3 sm:py-4 rounded-lg font-semibold transition-all text-sm sm:text-base ${
                    activeTab === 'iphone'
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Smartphone className="w-5 h-5 flex-shrink-0" />
                  <span>3D</span>
                </button>
              </div>
            </div>

            <div>
              {activeTab === 'gait' && <GaitAnalysis selectedPatient={selectedPatient} />}
              {activeTab === 'hand' && <HandAnalysis selectedPatient={selectedPatient} />}
              {activeTab === 'iphone' && <IPhoneRecorder selectedPatient={selectedPatient} />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ErrorBoundary>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/gait" element={<GaitAnalysisPage />} />
              <Route path="/hand" element={<HandAnalysisPage />} />
              <Route path="/analysis" element={<AppContent />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </ErrorBoundary>
  </QueryClientProvider>
);

export default App;