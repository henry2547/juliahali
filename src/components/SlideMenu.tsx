import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Menu,
  HelpCircle,
  Settings,
  Moon,
  Sun,
  ShieldAlert,
  Heart,
  Info,
  Share2,
  Bookmark,
  UserX,
  UserRound,
  MessagesSquare,
  MessageSquarePlus,
  ShieldCheck,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { quickExit } from "@/utils/quickExit";
import { cn } from "@/lib/utils";

interface SlideMenuProps {
  onShowHelp: () => void;
  onShowSettings?: () => void;
  onShowSavedAffirmations?: () => void;
  onShowAbout?: () => void;
  onShowBookmarks?: () => void;
  onShowDeleteAccount?: () => void;
  onShowFeedback?: () => void;
}

const INVITE_TEXT =
  "Join me on Julia — a safe, anonymous space for supportive conversations. No signup, chats vanish after 3 days. ";

const inviteUrl = () =>
  typeof window === "undefined" ? "" : window.location.origin;

const MenuItem = ({
  icon: Icon,
  label,
  hint,
  onClick,
  destructive = false,
}: {
  icon: typeof Menu;
  label: string;
  hint?: string;
  onClick: () => void;
  destructive?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      "flex w-full items-center gap-3 rounded-2xl border border-transparent px-3 py-2.5 text-left transition-colors",
      destructive
        ? "text-destructive hover:border-destructive/20 hover:bg-destructive/10"
        : "text-foreground hover:border-white/10 hover:bg-white/5",
    )}
  >
    <span
      className={cn(
        "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl",
        destructive
          ? "bg-destructive/10 text-destructive"
          : "bg-white/5 text-emerald-300",
      )}
    >
      <Icon className="h-4 w-4" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-medium">{label}</span>
      {hint && <span className="block truncate text-[11px] text-muted-foreground">{hint}</span>}
    </span>
  </button>
);

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
    {children}
  </p>
);

/**
 * Categorised slide-over navigation: Spaces, Wellness, Identity, Support and
 * Session controls, on a frosted glass surface.
 */
export const SlideMenu = ({
  onShowHelp,
  onShowSettings,
  onShowSavedAffirmations,
  onShowAbout,
  onShowBookmarks,
  onShowDeleteAccount,
  onShowFeedback,
}: SlideMenuProps) => {
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const handleInvite = async () => {
    const shareData = { title: "Julia", text: INVITE_TEXT, url: inviteUrl() };
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share(shareData);
        return;
      }
    } catch {
      // cancelled — fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(`${INVITE_TEXT}${inviteUrl()}`);
      toast.success("Invite link copied to clipboard");
    } catch {
      toast.error("Could not copy link. Try again.");
    }
  };

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-full border border-white/10 bg-white/5 text-foreground hover:bg-white/10"
          aria-label="Open menu"
          title="Menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-[86vw] max-w-sm border-l border-white/10 bg-[#111827]/95 px-2 pb-6 backdrop-blur-2xl"
      >
        <SheetHeader className="px-2 pb-2 pt-1 text-left">
          <SheetTitle className="flex items-center gap-2 text-base">
            <img
              src="/julia-logo.jpg"
              alt="Julia"
              className="h-8 w-8 rounded-xl object-cover ring-1 ring-white/10"
            />
            Julia
          </SheetTitle>
          <p className="text-[11px] text-muted-foreground">
            Anonymous, supportive, ephemeral.
          </p>
        </SheetHeader>

        <div className="max-h-[calc(100dvh-7rem)] overflow-y-auto pb-4">
          <SectionLabel>Spaces</SectionLabel>
          <MenuItem
            icon={MessagesSquare}
            label="Rooms"
            hint="Browse supportive conversations"
            onClick={() => navigate("/rooms")}
          />

          <SectionLabel>Wellness</SectionLabel>
          {onShowSavedAffirmations && (
            <MenuItem
              icon={Heart}
              label="Daily Affirmations"
              hint="Saved affirmations and today's note"
              onClick={onShowSavedAffirmations}
            />
          )}
          {onShowBookmarks && (
            <MenuItem
              icon={Bookmark}
              label="Saved Messages"
              hint="Messages you kept for later"
              onClick={onShowBookmarks}
            />
          )}

          <SectionLabel>Identity</SectionLabel>
          {onShowSettings && (
            <MenuItem
              icon={UserRound}
              label="Profile & Avatar"
              hint="Nickname, avatar and privacy"
              onClick={onShowSettings}
            />
          )}
          {onShowSettings && (
            <MenuItem
              icon={Settings}
              label="Settings"
              hint="Notifications, theme and data"
              onClick={onShowSettings}
            />
          )}

          <SectionLabel>Support</SectionLabel>
          <MenuItem
            icon={Share2}
            label="Invite a friend"
            hint="Share a link to Julia"
            onClick={handleInvite}
          />
          <MenuItem icon={HelpCircle} label="Help & Guide" onClick={onShowHelp} />
          {onShowFeedback && (
            <MenuItem
              icon={MessageSquarePlus}
              label="Send feedback"
              hint="Reaches the moderators anonymously"
              onClick={onShowFeedback}
            />
          )}
          {onShowAbout && <MenuItem icon={Info} label="About us" onClick={onShowAbout} />}

          <SectionLabel>Staff</SectionLabel>
          <MenuItem
            icon={ShieldCheck}
            label="Moderator"
            hint="Sign in to the admin dashboard"
            onClick={() => navigate("/moderation")}
          />

          <SectionLabel>Session</SectionLabel>
          <MenuItem
            icon={theme === "dark" ? Sun : Moon}
            label={theme === "dark" ? "Light mode" : "Dark mode"}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          />
          {onShowDeleteAccount && (
            <MenuItem
              icon={UserX}
              label="Delete account"
              hint="Remove your profile permanently"
              destructive
              onClick={onShowDeleteAccount}
            />
          )}
          <MenuItem
            icon={ShieldAlert}
            label="Quick Exit"
            hint="Wipe this session instantly"
            destructive
            onClick={() => void quickExit()}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
};
