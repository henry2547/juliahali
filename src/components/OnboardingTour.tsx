import { useState, useEffect, useCallback } from "react";
import { X, ChevronRight, ChevronLeft, MessageSquare, Search, Users, Menu, Send, AtSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TourStep {
  title: string;
  description: string;
  icon: React.ReactNode;
  target: string; // CSS selector or area description
  position: "top" | "bottom" | "center";
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "Welcome 👋",
    description: "You're in a private chat room. Messages disappear after 3 days. No accounts, no traces.",
    icon: <MessageSquare className="h-5 w-5" />,
    target: "header",
    position: "bottom",
  },
  {
    title: "Send a message",
    description: "Type below and press Enter to send. Your nickname is the only thing others see.",
    icon: <Send className="h-5 w-5" />,
    target: "input",
    position: "top",
  },
  {
    title: "Mention with @",
    description: "Type @ and pick a name to mention someone. They'll see an @ badge on this room.",
    icon: <AtSign className="h-5 w-5" />,
    target: "input",
    position: "top",
  },
  {
    title: "Search anything",
    description: "Open the search icon to find a message or person in this room.",
    icon: <Search className="h-5 w-5" />,
    target: "search",
    position: "bottom",
  },
  {
    title: "Menu ☰",
    description: "Tap the menu for online users, Whisper DMs, theme, help, and the Quick Exit button.",
    icon: <Menu className="h-5 w-5" />,
    target: "menu",
    position: "bottom",
  },
];

const STORAGE_KEY = "julia-hali-onboarding-completed";

interface OnboardingTourProps {
  enabled: boolean;
}

export const OnboardingTour = ({ enabled }: OnboardingTourProps) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const completed = localStorage.getItem(STORAGE_KEY);
    if (!completed) {
      const timer = setTimeout(() => setVisible(true), 800);
      return () => clearTimeout(timer);
    }
  }, [enabled]);

  const handleNext = useCallback(() => {
    if (currentStep < TOUR_STEPS.length - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      handleFinish();
    }
  }, [currentStep]);

  const handlePrev = useCallback(() => {
    if (currentStep > 0) setCurrentStep((s) => s - 1);
  }, [currentStep]);

  const handleFinish = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, "true");
    setVisible(false);
  }, []);

  if (!visible) return null;

  const step = TOUR_STEPS[currentStep];
  const isFirst = currentStep === 0;
  const isLast = currentStep === TOUR_STEPS.length - 1;
  const progress = ((currentStep + 1) / TOUR_STEPS.length) * 100;

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 z-[60] bg-black/50 animate-in fade-in-0 duration-300" onClick={handleFinish} />

      {/* Tooltip Card */}
      <div
        className={cn(
          "fixed z-[61] w-[calc(100%-2rem)] max-w-sm mx-auto animate-in fade-in-0 slide-in-from-bottom-4 duration-300",
          step.position === "bottom" && "top-16 sm:top-20 left-1/2 -translate-x-1/2",
          step.position === "top" && "bottom-20 sm:bottom-24 left-1/2 -translate-x-1/2",
          step.position === "center" && "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
        )}
      >
        <div className="bg-card border rounded-xl shadow-xl p-4 sm:p-5 relative">
          {/* Close button */}
          <button
            onClick={handleFinish}
            className="absolute top-2 right-2 p-1 rounded-full hover:bg-muted transition-colors"
            aria-label="Skip tour"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>

          {/* Icon + Content */}
          <div className="flex items-start gap-3 mb-3 pr-6">
            <div className="p-2 rounded-lg bg-primary/10 text-primary flex-shrink-0">
              {step.icon}
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-sm sm:text-base text-foreground">{step.title}</h3>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">{step.description}</p>
            </div>
          </div>

          {/* Progress bar */}
          <div className="w-full h-1 bg-muted rounded-full mb-3 overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs text-muted-foreground">
              {currentStep + 1} of {TOUR_STEPS.length}
            </span>
            <div className="flex items-center gap-2">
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

        {/* Arrow indicator */}
        {step.position === "bottom" && (
          <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 rotate-45 bg-card border-l border-t rounded-tl-sm" />
        )}
        {step.position === "top" && (
          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4 rotate-45 bg-card border-r border-b rounded-br-sm" />
        )}
      </div>
    </>
  );
};
