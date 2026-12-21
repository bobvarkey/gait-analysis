import React, { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Activity, Loader2 } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";

// Lazy load pages to reduce initial bundle
const Index = lazy(() => import("./pages/Index"));
const GaitAnalysisPage = lazy(() => import("./pages/GaitAnalysisPage").then(m => ({ default: m.GaitAnalysisPage })));
const HandAnalysisPage = lazy(() => import("./pages/HandAnalysisPage").then(m => ({ default: m.HandAnalysisPage })));
const FreeMoCapPage = lazy(() => import("./pages/FreeMoCapPage").then(m => ({ default: m.FreeMoCapPage })));

const queryClient = new QueryClient();

// Loading fallback component
const PageLoader = () => (
  <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
    <div className="text-center">
      <div className="flex items-center justify-center mb-4">
        <Activity className="w-10 h-10 text-blue-600 mr-3 animate-pulse" />
        <h1 className="text-2xl font-bold text-gray-900">Movement Analysis</h1>
      </div>
      <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
      <p className="text-gray-600 mt-4">Loading...</p>
    </div>
  </div>
);

// Error boundary for catching errors
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md text-center">
            <Activity className="w-12 h-12 text-blue-600 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-gray-900 mb-2">Something went wrong</h1>
            <p className="text-gray-600 mb-4">The application encountered an unexpected error.</p>
            {this.state.error && (
              <pre className="text-xs bg-gray-100 p-3 rounded mb-4 overflow-auto max-h-40 text-left">
                {this.state.error.message}
              </pre>
            )}
            <button
              onClick={() => window.location.reload()}
              className="bg-blue-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Suspense fallback={<PageLoader />}>
              <AppLayout>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/index" element={<Navigate to="/" replace />} />
                  <Route path="/analysis" element={<GaitAnalysisPage />} />
                  <Route path="/dashboard" element={<Navigate to="/analysis" replace />} />
                  <Route path="/gait" element={<GaitAnalysisPage />} />
                  <Route path="/hand" element={<HandAnalysisPage />} />
                  <Route path="/freemocap" element={<FreeMoCapPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppLayout>
            </Suspense>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;