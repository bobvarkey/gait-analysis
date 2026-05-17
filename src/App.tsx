import { useState, useEffect } from 'react';
import PatientManager from './components/PatientManager';
import GaitAnalysis from './pages/GaitAnalysis';
import HandAnalysis from './pages/HandAnalysis';
import IPhoneRecorder from './components/iPhoneRecorder';
import { Patient } from './types';
import { Activity, Footprints, Hand, Smartphone } from 'lucide-react';

function App() {
  const [activeTab, setActiveTab] = useState<'gait' | 'hand' | 'iphone'>('gait');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  // Detect mobile device
  useEffect(() => {
    const checkMobile = () => {
      const userAgent = navigator.userAgent.toLowerCase();
      const isMobileDevice = /iphone|ipad|ipod|android|webos|blackberry|iemobile|opera mini/i.test(userAgent);
      const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
      setIsMobile(isMobileDevice || isTouchDevice || window.innerWidth < 768);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <nav className="bg-white shadow-lg border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Activity className="w-8 h-8 text-blue-600" />
              <h1 className="text-2xl font-bold text-gray-900">Movement Analysis Platform</h1>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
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
                  className={`flex-1 flex items-center justify-center space-x-2 px-6 py-4 rounded-lg font-semibold transition-all ${
                    activeTab === 'gait'
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Footprints className="w-6 h-6" />
                  <span>Gait Analysis</span>
                </button>
                <button
                  onClick={() => setActiveTab('hand')}
                  className={`flex-1 flex items-center justify-center space-x-2 px-6 py-4 rounded-lg font-semibold transition-all ${
                    activeTab === 'hand'
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Hand className="w-6 h-6" />
                  <span>Hand Movement</span>
                </button>

                {isMobile && (
                  <button
                    onClick={() => setActiveTab('iphone')}
                    className={`flex-1 flex items-center justify-center space-x-2 px-6 py-4 rounded-lg font-semibold transition-all ${
                      activeTab === 'iphone'
                        ? 'bg-blue-600 text-white shadow-md'
                        : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Smartphone className="w-6 h-6" />
                    <span>3D Capture</span>
                  </button>
                )}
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

export default App;
