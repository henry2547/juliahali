import { useCallback, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import Landing from "./pages/Landing";
import Rooms from "./pages/Rooms";
import ChatRoom from "./pages/ChatRoom";
import NotFound from "./pages/NotFound";
import Moderation from "./pages/Moderation";
import Dashboard from "./pages/Dashboard";
import SystemLogs from "./pages/SystemLogs";
import ModerationPanel from "./pages/ModerationPanel";
import PanicControls from "./pages/PanicControls";
import Recovery from "./pages/Recovery";
import OAuthConsent from "./pages/OAuthConsent";
import OfflineOverlay from "./components/OfflineOverlay";
import SplashScreen from "./components/SplashScreen";
import { MessageNotifications } from "./components/MessageNotifications";
import { BottomNav } from "./components/BottomNav";
import { WhisperProvider } from "./contexts/WhisperProvider";

const queryClient = new QueryClient();

const SPLASH_KEY = "julia-splash-shown";

const readSplashSeen = () => {
  try {
    return sessionStorage.getItem(SPLASH_KEY) === "1";
  } catch {
    return false;
  }
};

const App = () => {
  const [showSplash, setShowSplash] = useState(() => !readSplashSeen());

  const finishSplash = useCallback(() => {
    try {
      sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setShowSplash(false);
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <OfflineOverlay />
          {showSplash && <SplashScreen onDone={finishSplash} />}
          <BrowserRouter>
            <WhisperProvider>
              <MessageNotifications />
              <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/rooms" element={<Rooms />} />
              <Route path="/room/:roomId" element={<ChatRoom />} />
              <Route path="/moderation" element={<Moderation />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/logs" element={<SystemLogs />} />
              <Route path="/moderation-panel" element={<ModerationPanel />} />
              <Route path="/panic-controls" element={<PanicControls />} />
              <Route path="/recovery" element={<Recovery />} />
              <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
              <BottomNav />
            </WhisperProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
};

export default App;
