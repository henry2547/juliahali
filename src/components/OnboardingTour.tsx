import { useState, useEffect, useCallback, useLayoutEffect } from "react";
import { X, ChevronRight, ChevronLeft, MessageSquare, Search, Menu, Send, AtSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TourStep {
  title: string;
  description: string;
  icon: React.ReactNode;
  selector: string;
  placement: "top" | "bottom";
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "Welcome 👋",
    description: "This is your chat room. Messages auto-delete after 3 days — your privacy stays yours.",
    icon: <MessageSquare className="h-5 w-5" />,
    selector: '[data-tour="header"]',
    placement: "bottom",
  },
  {
    title: "Send a message",
    description: "Type here and press Enter. Only your nickname is shown.",
    icon: <Send className="h-5 w-5" />,
    selector: '[data-tour="input"]',
    placement: "top",
  },
  {
    title: "Mention someone",
    description: "Type @ then a name to mention them. They'll see an @ badge on this room.",
    icon: <AtSign className="h-5 w-5" />,
    selector: '[data-tour="input"]',
    placement: "top",
  },
  {
    title: "Search messages",
    description: "Tap the magnifier to find any message in this room.",
    icon: <Search className="h-5 w-5" />,
    selector: '[data-tour="search"]',
    placement: "bottom",
  },
  {
    title: "More options",
    description: "Open the menu for online users, Whisper DMs, theme, help, and Quick Exit.",
    icon: <Menu className="h-5 w-5" />,
    selector: '[data-tour="menu"]',
    placement: "bottom",
  },
];

const STORAGE_KEY = "julia-hali-onboarding-completed";
const SKIP_KEY = "julia-hali-onboarding-skipped";

interface OnboardingTourProps {
  enabled: boolean;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const OnboardingTour = ({ enabled }: OnboardingTourProps) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const [rect, setRect] = useState<Rect | null>(null);

  // Show on first load (or re-open if user previously skipped)
  useEffect(() => {
    if (!enabled) return;
    const completed = localStorage.getItem(STORAGE_KEY);
    if (completed) return;
    const timer = setTimeout(() => setVisible(true), 600);
    return () => clearTimeout(timer);
  }, [enabled]);

  // Measure target element each step / on resize
  useLayoutEffect(() => {
    if (!visible) return;
    const step = TOUR_STEPS[currentStep];

    const measure = () => {
      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };

    measure();
    const id = window.setTimeout(measure, 150); // settle after layout
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [visible, currentStep]);

  const handleNext = useCallback(() => {
    if (currentStep < TOUR_STEPS.length - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      localStorage.setItem(STORAGE_KEY, "true");
      localStorage.removeItem(SKIP_KEY);
      setVisible(false);
    }
  }, [currentStep]);

  const handlePrev = useCallback(() => {
    if (currentStep > 0) setCurrentStep((s) => s - 1);
  }, [currentStep]);

  const handleSkip = useCallback(() => {
    // Mark as skipped so it re-opens next time, until they finish
    localStorage.setItem(SKIP_KEY, "true");
    setVisible(false);
  }, []);

  if (!visible) return null;

  const step = TOUR_STEPS[currentStep];
  const isFirst = currentStep === 0;
  const isLast = currentStep === TOUR_STEPS.length - 1;
  const progress = ((currentStep + 1) / TOUR_STEPS.length) * 100;

  // Spotlight padding around target
  const PAD = 6;
  const spotlight = rect
    ? {
        top: rect.top - PAD,
        left: rect.left - PAD,
        width: rect.width + PAD * 2,
        height: rect.height + PAD * 2,
      }
    : null;

  // Tooltip position relative to spotlight
  const tooltipStyle: React.CSSProperties = (() => {
    if (!spotlight) return { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
    if (step.placement === "bottom") {
      return {
        top: Math.min(spotlight.top + spotlight.height + 12, window.innerHeight - 220),
        left: "50%",
        transform: "translateX(-50%)",
      };
    }
    return {
      top: Math.max(spotlight.top - 12 - 200, 12),
      left: "50%",
      transform: "translateX(-50%)",
    };
  })();

  return (
    <>
      {/* Spotlight overlay using inset box-shadow */}
      <div className="fixed inset-0 z-[60] pointer-events-none animate-in fade-in-0 duration-300">
        {spotlight ? (
          <div
            className="absolute rounded-xl transition-all duration-300 ease-out pointer-events-none"
            style={{
              top: spotlight.top,
              left: spotlight.left,
              width: spotlight.width,
              height: spotlight.height,
              boxShadow: "0 0 0 9999px hsl(var(--background) / 0.78)",
              outline: "2px solid hsl(var(--primary))",
              outlineOffset: "0px",
            }}
          />
        ) : (
          <div className="absolute inset-0 bg-background/70" />
        )}
      </div>

      {/* Tap-catcher to skip when clicking outside */}
      <div className="fixed inset-0 z-[60]" onClick={handleSkip} />

      {/* Tooltip Card */}
      <div
        className="fixed z-[61] w-[calc(100%-2rem)] max-w-sm animate-in fade-in-0 zoom-in-95 duration-200"
        style={tooltipStyle}
      >
        <div className="bg-card border rounded-xl shadow-xl p-4 sm:p-5 relative">
          <button
            onClick={handleSkip}
            className="absolute top-2 right-2 p-1 rounded-full hover:bg-muted transition-colors"
            aria-label="Skip tour"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>

          <div className="flex items-start gap-3 mb-3 pr-6">
            <div className="p-2 rounded-lg bg-primary/10 text-primary flex-shrink-0">
              {step.icon}
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-sm sm:text-base text-foreground">{step.title}</h3>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">{step.description}</p>
            </div>
          </div>

          <div className="w-full h-1 bg-muted rounded-full mb-3 overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs text-muted-foreground">
              {currentStep + 1} of {TOUR_STEPS.length}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={handleSkip} className="h-7 px-2 text-xs">
                Skip
              </Button>
              {!isFirst && (
                <Button variant="ghost" size="sm" onClick={handlePrev} className="h-7 px-2 text-xs">
                  <ChevronLeft className="h-3 w-3 mr-1" />
                  Back
                </Button>
              )}
              <Button size="sm" onClick={handleNext} className="h-7 px-3 text-xs">
                {isLast ? "Got it!" : "Next"}
                {!isLast && <ChevronRight className="h-3 w-3 ml-1" />}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
