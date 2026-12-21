import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { BackToHomeButton } from "@/components/BackToHomeButton";

const HOME_PATHS = new Set(["/", "/index"]);

function isHomePath(pathname: string): boolean {
  return HOME_PATHS.has(pathname);
}

export function AppLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const showBackToHome = !isHomePath(location.pathname);

  return (
    <>
      {showBackToHome && (
        <nav
          aria-label="Page navigation"
          className="sticky top-0 z-[60] h-12 border-b border-border bg-card/80 backdrop-blur-sm"
        >
          <div className="container mx-auto flex h-full items-center px-4">
            <BackToHomeButton />
          </div>
        </nav>
      )}
      {children}
    </>
  );
}
