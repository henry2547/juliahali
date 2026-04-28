import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, X, WifiOff } from "lucide-react";

export const OfflineOverlay = () => {
  const [online, setOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [retrying, setRetrying] = useState(false);
  const didMount = useRef(false);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      toast.success("Back online", {
        description: "Reconnected to Julia. You're all set.",
        icon: <Check className="h-4 w-4" />,
      });
    };
    const goOffline = () => {
      setOnline(false);
      toast.error("You're offline", {
        description: "Check your connection to keep chatting.",
        icon: <WifiOff className="h-4 w-4" />,
      });
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    didMount.current = true;
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const handleRetry = async () => {
    setRetrying(true);
    try {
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
    <div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-background p-6">
      <div className="flex w-full max-w-sm flex-col items-center text-center">
        <div className="relative w-48 sm:w-64">
          <div className="flex aspect-square w-full items-center justify-center rounded-full bg-muted/40">
            <WifiOff className="h-20 w-20 text-muted-foreground/60 sm:h-24 sm:w-24" strokeWidth={1.5} />
          </div>
          <img
            src="/images/no-internet.png"
            alt=""
            width={768}
            height={768}
            className="absolute inset-0 h-full w-full select-none object-contain"
            draggable={false}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        </div>
        <h2 className="mt-2 text-lg font-semibold">No internet connection</h2>

        <div className="mt-4 w-full rounded-2xl border border-border bg-muted/40 p-4 text-left">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            While you're offline
          </p>
          <ul className="space-y-1.5 text-sm">
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>Read messages already loaded on this device</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>Type and save drafts — they'll wait for you</span>
            </li>
            <li className="flex items-start gap-2">
              <X className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <span>Sending messages or joining rooms</span>
            </li>
            <li className="flex items-start gap-2">
              <X className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <span>New messages, reactions, or Whisper DMs</span>
            </li>
          </ul>
        </div>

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
