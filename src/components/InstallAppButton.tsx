import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export const InstallAppButton = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const dismissed = sessionStorage.getItem("install-dismissed") === "true";
    if (dismissed) return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // @ts-ignore
      window.navigator.standalone === true;
    if (isStandalone) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handler);

    // Fallback: show button after short delay even if event hasn't fired (iOS / unsupported)
    const timer = setTimeout(() => setVisible(true), 1500);

    const installedHandler = () => {
      setInstalled(true);
      setVisible(false);
    };
    window.addEventListener("appinstalled", installedHandler);

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installedHandler);
      clearTimeout(timer);
    };
  }, []);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setVisible(false);
      }
      setDeferredPrompt(null);
    } else {
      // Fallback instructions
      alert(
        "To install: open your browser menu and tap 'Add to Home Screen' or 'Install app'."
      );
    }
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    sessionStorage.setItem("install-dismissed", "true");
    setVisible(false);
  };

  if (installed || !visible) return null;

  return (
    <div
      className={cn(
        "fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6",
        "animate-in slide-in-from-bottom-4 fade-in duration-500"
      )}
    >
      <div className="relative flex items-center gap-1">
        <span className="absolute inset-0 rounded-full bg-primary/40 animate-ping pointer-events-none" />
        <Button
          onClick={handleInstall}
          size="sm"
          className={cn(
            "relative rounded-full shadow-lg gap-2 px-4 h-10",
            "bg-gradient-to-r from-primary to-accent text-primary-foreground",
            "hover:scale-105 transition-transform"
          )}
        >
          <Download className="h-4 w-4" />
          <span className="text-xs sm:text-sm font-semibold">Install App</span>
        </Button>
        <button
          type="button"
          onClick={handleDismiss}
          className="relative h-7 w-7 inline-flex items-center justify-center rounded-full bg-background/80 backdrop-blur border border-border shadow hover:bg-muted transition-colors"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
