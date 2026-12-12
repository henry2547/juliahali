import { useLocation, Navigate } from "react-router-dom";
import { useEffect } from "react";

/**
 * Staff pages are often opened by pasting a path into the address bar, which
 * can arrive with a host prefix (e.g. /preview/3000/moderation) or a common
 * spelling of the same route. Send those to the real moderation route instead
 * of dead-ending on a 404.
 */
const STAFF_PATH = /\/(moderation|moderator|admin)(\/|$)/i;

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  if (STAFF_PATH.test(location.pathname)) {
    return <Navigate to="/moderation" replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">Oops! Page not found</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
