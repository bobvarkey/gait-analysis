import { Link } from 'react-router-dom';
import { ArrowLeft, Boxes } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FreeMoCapProcessor from '@/components/FreeMoCapProcessor';

export function FreeMoCapPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b border-border bg-card/50 backdrop-blur-sm">
        <div className="container mx-auto flex items-center justify-between gap-3 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2">
              <Boxes className="h-6 w-6 text-primary" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold leading-tight sm:text-lg">FreeMoCap 3D Tracking</h1>
              <p className="text-xs text-muted-foreground leading-snug">
                Markerless multi-webcam skeletal reconstruction
              </p>
            </div>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Home
            </Link>
          </Button>
        </div>
      </header>

      <main className="container mx-auto max-w-6xl px-4 py-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold">Turn webcam feeds into 3D skeletal data</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Record from multiple ordinary cameras, upload multi-angle videos, or import an existing FreeMoCap session.
          </p>
        </div>
        <FreeMoCapProcessor />
      </main>
    </div>
  );
}

export default FreeMoCapPage;
