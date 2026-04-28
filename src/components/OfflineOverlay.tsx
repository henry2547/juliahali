import { useEffect, useState } from "react";
import noInternet from "@/assets/no-internet.png";

export const OfflineOverlay = () => {
  const [online, setOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      // Try a lightweight request to confirm real connectivity
      await fetch(window.location.origin + "/manifest.json", {
        cache: "no-store",
      });
      if (navigator.onLine) {
        setOnline(true);
        window.location.reload();
        return;
      }
    } catch {
      // still offline
    }
    setTimeout(() => setRetrying(false), 600);
  };

  if (online) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background p-6">
      <div className="flex max-w-sm flex-col items-center text-center">
        <img
          src={noInternet}
          alt="No internet connection"
          className="w-full max-w-xs select-none"
          draggable={false}
        />
        <button
          onClick={handleRetry}
          disabled={retrying}
          className="mt-6 rounded-full bg-primary px-8 py-3 text-sm font-semibold uppercase tracking-wide text-primary-foreground shadow-md transition-all hover:opacity-90 active:scale-95 disabled:opacity-60"
        >
          {retrying ? "Checking…" : "Tap to retry"}
        </button>
      </div>
    </div>
  );
};

export default OfflineOverlay;
