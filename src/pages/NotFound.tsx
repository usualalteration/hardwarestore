import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { ArrowLeft, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="bg-blueprint flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-md border bg-card p-8 text-center shadow-plate">
        <div className="relative mx-auto mb-6 w-fit">
          <p className="signage text-[5rem] font-bold leading-none tracking-tight text-muted-foreground/30">
            404
          </p>
          <span className="hazard-bar absolute inset-x-0 bottom-3 mx-auto h-2 w-24 rounded-full" aria-hidden="true" />
        </div>
        <p className="plate-label">Route not found</p>
        <h1 className="signage mt-2 text-2xl font-bold">This shelf is empty</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page <span className="tnum">{location.pathname}</span> does not exist in this workshop.
        </p>
        <Button className="mt-6" asChild>
          <Link to="/">
            <ArrowLeft className="h-4 w-4" /> Back to the dashboard
          </Link>
        </Button>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Wrench className="h-3.5 w-3.5" /> Hardware Store ERP · Milano
        </p>
      </div>
    </div>
  );
};

export default NotFound;
