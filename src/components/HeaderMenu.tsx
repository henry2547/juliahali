import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface HeaderMenuProps {
  onShowHelp: () => void;
  onShowSettings?: () => void;
  showSettings?: boolean;
  onShowSavedAffirmations?: () => void;
  onShowAbout?: () => void;
  onShowBookmarks?: () => void;
  onShowDeleteAccount?: () => void;
}

const INVITE_URL = "https://juliahali.lovable.app";
const INVITE_TEXT =
  "Join me on Julia Hali — a safe, anonymous space for supportive conversations. No signup, chats vanish after 3 days. ";

export const HeaderMenu = ({
  onShowHelp,
  onShowSettings,
  showSettings = false,
  onShowSavedAffirmations,
  onShowAbout,
  onShowBookmarks,
  onShowDeleteAccount,
}: HeaderMenuProps) => {
  const { theme, setTheme } = useTheme();

  const handleInvite = async () => {
    const shareData = {
      title: "Julia Hali",
      text: INVITE_TEXT,
      url: INVITE_URL,
    };
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share(shareData);
        return;
      }
    } catch {
      // user cancelled or share failed — fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(`${INVITE_TEXT}${INVITE_URL}`);
      toast.success("Invite link copied to clipboard");
    } catch {
      toast.error("Could not copy link. Try again.");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8">
          <Menu className="h-5 w-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={handleInvite}>
          <Share2 className="h-4 w-4 mr-2" />
          Invite a friend
        </DropdownMenuItem>
        {onShowSavedAffirmations && (
          <DropdownMenuItem onClick={onShowSavedAffirmations}>
            <Heart className="h-4 w-4 mr-2" />
            Saved Affirmations
          </DropdownMenuItem>
        )}
        {onShowBookmarks && (
          <DropdownMenuItem onClick={onShowBookmarks}>
            <Bookmark className="h-4 w-4 mr-2" />
            Saved Messages
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onShowHelp}>
          <HelpCircle className="h-4 w-4 mr-2" />
          Help & Guide
        </DropdownMenuItem>
        {onShowAbout && (
          <DropdownMenuItem onClick={onShowAbout}>
            <Info className="h-4 w-4 mr-2" />
            About Us
          </DropdownMenuItem>
        )}
        {showSettings && onShowSettings && (
          <DropdownMenuItem onClick={onShowSettings}>
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            setTheme(theme === "dark" ? "light" : "dark");
          }}
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 mr-2" />
          ) : (
            <Moon className="h-4 w-4 mr-2" />
          )}
          {theme === "dark" ? "Light Mode" : "Dark Mode"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {onShowDeleteAccount && (
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={onShowDeleteAccount}
          >
            <UserX className="h-4 w-4 mr-2" />
            Delete Account
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={async () => {
            try {
              await supabase.auth.signOut();
            } catch {
              // ignore
            }
            const keysToRemove = Object.keys(localStorage).filter(
              (k) =>
                (k.startsWith("julia-hali") && !k.startsWith("julia-hali-reclaim:")) ||
                k.startsWith("sb-")
            );
            keysToRemove.forEach((k) => localStorage.removeItem(k));
            sessionStorage.clear();
            sessionStorage.setItem("julia-hali-just-logged-out", "1");
            window.location.replace("/");
          }}
        >
          <ShieldAlert className="h-4 w-4 mr-2" />
          Quick Exit
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
