import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { MessageSquare, MessageSquarePlus, Radio } from "lucide-react";
import { useWhisperContext } from "@/contexts/WhisperProvider";
import { useActiveUsers } from "@/hooks/useActiveUsers";
import { WhisperDirectDialog } from "@/components/WhisperDirectDialog";
import { FeedbackDialog } from "@/components/FeedbackDialog";
import { UserProfileDialog } from "@/components/UserProfileDialog";
import { UserAvatar } from "@/components/UserAvatar";
import { cn } from "@/lib/utils";

/**
 * Floating mobile dock: rooms, whispers, feedback and the anonymous profile.
 * Shown on the room list and inside a room; hidden while the on-screen
 * keyboard is open so it never covers the composer.
 */
export const BottomNav = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const whisper = useWhisperContext();
  const { activeUsers } = useActiveUsers();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [showWhispers, setShowWhispers] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const inRoom = pathname.startsWith("/room/");
  const visible = pathname === "/rooms" || inRoom;
  const roomId = inRoom ? pathname.split("/")[2] ?? null : null;
  const pendingWhispers = whisper.pendingRequests.length;

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => setKeyboardOpen(window.innerHeight - viewport.height > 140);
    viewport.addEventListener("resize", sync);
    return () => viewport.removeEventListener("resize", sync);
  }, []);

  if (!visible) return null;

  // Hide only the dock bar while the keyboard is open. Unmounting the whole
  // component would also unmount the dialogs below, which closes them, which
  // closes the keyboard, which remounts them — an endless open/close loop that
  // looks like the page flickering.
  const dockHidden = inRoom && keyboardOpen;

  const itemClass =
    "relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] font-medium transition-colors";

  return (
    <>
      <nav
        aria-label="Primary"
        className={cn(
          "fixed bottom-0 left-0 right-0 z-40 border-t border-border/50 bg-background/85 shadow-[0_-8px_30px_-12px_rgba(0,0,0,0.45)] backdrop-blur-md pb-[max(env(safe-area-inset-bottom),0.375rem)] pt-1.5",
          dockHidden && "hidden"
        )}
      >
        <div className="mx-auto flex max-w-md items-stretch gap-1 px-2">
          <button
            type="button"
            onClick={() => navigate("/rooms")}
            aria-current={pathname === "/rooms" ? "page" : undefined}
            className={cn(
              itemClass,
              pathname === "/rooms"
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <span className="relative">
              <MessageSquare className="h-5 w-5" />
              {activeUsers.length > 1 && (
                <span className="absolute -right-1.5 -top-1 flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
              )}
            </span>
            Rooms
          </button>

          <button
            type="button"
            onClick={() => setShowWhispers(true)}
            className={cn(itemClass, "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
          >
            <span className="relative">
              <Radio className="h-5 w-5" />
              {pendingWhispers > 0 && (
                <span className="absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">
                  {pendingWhispers}
                </span>
              )}
            </span>
            Whispers
          </button>

          <button
            type="button"
            onClick={() => setShowFeedback(true)}
            className={cn(itemClass, "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
          >
            <MessageSquarePlus className="h-5 w-5" />
            Feedback
          </button>

          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className={cn(itemClass, "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
          >
            <UserAvatar
              nickname={whisper.currentNickname || "Julia"}
              size="xs"
              online={!!whisper.currentUserId}
            />
            Profile
          </button>
        </div>
      </nav>

      <WhisperDirectDialog
        open={showWhispers}
        onOpenChange={setShowWhispers}
        activeUsers={activeUsers}
      />
      <FeedbackDialog open={showFeedback} onOpenChange={setShowFeedback} roomId={roomId} />
      <UserProfileDialog
        open={showProfile}
        onOpenChange={setShowProfile}
        userId={whisper.currentUserId || null}
        currentUserId={whisper.currentUserId}
      />
    </>
  );
};
