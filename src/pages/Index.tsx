import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Footprints, Hand, ArrowRight, Activity, CheckCircle, AlertTriangle, Boxes } from 'lucide-react';
import { Link } from 'react-router-dom';

// Simple function to check WebGL availability
function checkWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return gl !== null;
  } catch {
    return false;
  }
}

const Index: React.FC = () => {
  const [webglSupported, setWebglSupported] = useState<boolean | null>(null);

  useEffect(() => {
    // Check WebGL after mount (client-side only)
    setWebglSupported(checkWebGL());
  }, []);

  return (
    <div className="min-h-screen bg-background">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_hsl(174_72%_56%_/_0.15),_transparent_50%)]" />
        
        <div className="container mx-auto px-4 py-16 relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto"
          >
            {/* WebGL Status Banner */}
            {webglSupported !== null && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full mb-6 ${
                  webglSupported 
                    ? 'bg-green-500/10 border border-green-500/20' 
                    : 'bg-yellow-500/10 border border-yellow-500/20'
                }`}
              >
                {webglSupported ? (
                  <>
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    <span className="text-sm text-green-600 font-medium">AI Pose Detection Ready</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4 text-yellow-500" />
                    <span className="text-sm text-yellow-600 font-medium">Limited Mode - WebGL Unavailable</span>
                  </>
                )}
              </motion.div>
            )}

            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 mb-6">
              <Activity className="h-4 w-4 text-primary" />
              <span className="text-sm text-primary font-medium">On-Device Vision Analysis</span>
            </div>
            
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              <span className="text-gradient">Clinical Gait & Hand Analysis</span>
              <br />
              <span className="text-foreground">On-Device & LiDAR Powered</span>
            </h1>
            
            <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">
              Advanced movement analysis leveraging on-device Vision and LiDAR for true 3D tracking.
              Clinical-grade metrics for walking speed, balance, and fine-motor tremor.
            </p>
          </motion.div>

          {/* Analysis Cards */}
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="grid md:grid-cols-2 xl:grid-cols-3 gap-6 max-w-6xl mx-auto mt-8"
          >
            {/* Gait Analysis Card */}
            <Link to="/gait" className="group">
              <div className="glass-card p-6 h-full transition-all duration-300 hover:border-primary/50 hover:shadow-xl hover:shadow-primary/20 hover:-translate-y-1">

                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-xl bg-primary/10 group-hover:bg-primary/20 transition-colors">
                    <Footprints className="h-8 w-8 text-primary" />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-xl font-semibold mb-2 group-hover:text-primary transition-colors">
                      Gait & Balance Analysis
                    </h2>
                    <p className="text-muted-foreground text-sm mb-4">
                      Comprehensive walking analysis with Dynamic Gait Index scoring
                    </p>
                    
                    <ul className="space-y-2 text-sm text-muted-foreground mb-4">
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Walking speed & cadence
                      </li>
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Step & stride length
                      </li>
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Balance & symmetry score
                      </li>
                    </ul>

                    <button className="flex items-center gap-2 text-primary font-medium hover:text-primary/80 transition-colors">
                      Start Analysis
                      <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              </div>
            </Link>

            {/* Hand Movement Card */}
            <Link to="/hand" className="group">
              <div className="glass-card p-6 h-full transition-all duration-300 hover:border-primary/50 hover:shadow-xl hover:shadow-primary/20 hover:-translate-y-1">
                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-xl bg-primary/10 group-hover:bg-primary/20 transition-colors">
                    <Hand className="h-8 w-8 text-primary" />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-xl font-semibold mb-2 group-hover:text-primary transition-colors">
                      Hand Movement Analysis
                    </h2>
                    <p className="text-muted-foreground text-sm mb-4">
                      Fine motor assessment with cogwheeling detection
                    </p>
                    
                    <ul className="space-y-2 text-sm text-muted-foreground mb-4">
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Amplitude measurement
                      </li>
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Frequency analysis
                      </li>
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Cogwheeling detection
                      </li>
                    </ul>

                    <button className="flex items-center gap-2 text-primary font-medium hover:text-primary/80 transition-colors">
                      Start Analysis
                      <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              </div>
            </Link>

            {/* FreeMoCap Card */}
            <Link to="/freemocap" className="group md:col-span-2 xl:col-span-1">
              <div className="glass-card p-6 h-full transition-all duration-300 hover:border-primary/50 hover:shadow-xl hover:shadow-primary/20 hover:-translate-y-1">
                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-xl bg-primary/10 group-hover:bg-primary/20 transition-colors">
                    <Boxes className="h-8 w-8 text-primary" />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-xl font-semibold mb-2 group-hover:text-primary transition-colors">
                      FreeMoCap 3D Tracking
                    </h2>
                    <p className="text-muted-foreground text-sm mb-4">
                      Markerless multi-webcam capture that reconstructs research-grade 3D skeletons
                    </p>

                    <ul className="space-y-2 text-sm text-muted-foreground mb-4">
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Live multi-camera recording
                      </li>
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Multi-angle video upload
                      </li>
                      <li className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Import CSV, NPY, or JSON sessions
                      </li>
                    </ul>

                    <button className="flex items-center gap-2 text-primary font-medium hover:text-primary/80 transition-colors">
                      Start 3D Tracking
                      <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              </div>
            </Link>
          </motion.div>

          {/* Features */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="mt-16 text-center"
          >
            <p className="text-sm text-muted-foreground mb-4">Powered by Core On-Device Tech</p>
            <div className="flex items-center justify-center gap-8 text-muted-foreground">
              <span className="font-mono text-sm">Vision SDK</span>
              <span className="text-border">•</span>
              <span className="font-mono text-sm">LiDAR Depth</span>
              <span className="text-border">•</span>
              <span className="font-mono text-sm">Real-time 60fps</span>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};

export default Index;