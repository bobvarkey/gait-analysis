import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BackToHomeButton() {
  return (
    <Button asChild variant="outline" size="sm" className="shrink-0">
      <Link to="/" aria-label="Back to Home">
        <ArrowLeft aria-hidden="true" />
        Back to Home
      </Link>
    </Button>
  );
}
