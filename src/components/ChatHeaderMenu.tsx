import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Menu, HelpCircle, Search, Users, Moon, Sun, ShieldAlert } from "lucide-react";
import { WhisperInbox } from "@/components/WhisperInbox";
import { useTheme } from "next-themes";
import { supabase } from "@/integrations/supabase/client";

interface ChatHeaderMenuProps {
  onShowHelp: () => void;
  onToggleSearch: () => void;
  onToggleUsers: () => void;
  showSearch: boolean;
  showActiveUsers: boolean;
  whisperProps: {
    pendingRequests: any[];
    acceptedChats: any[];
    currentUserId: string;
    onAccept: (id: string) => void;
    onReject: (id: string) => void;
    onOpenChat: (request: any) => void;
  };
}

export const ChatHeaderMenu = ({
  onShowHelp,
  onToggleSearch,
  onToggleUsers,
  showSearch,
  showActiveUsers,
  whisperProps,
}: ChatHeaderMenuProps) => {
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex items-center gap-1">
      {/* Always visible: search & whisper */}
      <Button data-tour="search" variant="ghost" size="icon" className="h-8 w-8" onClick={onToggleSearch} title="Search messages">
        <Search className="h-4 w-4" />
      </Button>
      <WhisperInbox {...whisperProps} />

      {/* Hamburger for the rest */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button data-tour="menu" variant="ghost" size="icon" className="h-8 w-8">
            <Menu className="h-5 w-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={onToggleUsers}>
            <Users className="h-4 w-4 mr-2" />
            {showActiveUsers ? "Hide Users" : "Active Users"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onShowHelp}>
            <HelpCircle className="h-4 w-4 mr-2" />
            Help & Guide
          </DropdownMenuItem>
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
    </div>
  );
};
