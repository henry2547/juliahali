import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Menu, HelpCircle, Search, Users, Moon, Sun, ShieldAlert, Megaphone } from "lucide-react";
import { WhisperInbox } from "@/components/WhisperInbox";
import { useTheme } from "next-themes";
import { quickExit } from "@/utils/quickExit";

interface ChatHeaderMenuProps {
  onShowHelp: () => void;
  onToggleSearch: () => void;
  onToggleUsers: () => void;
  showSearch: boolean;
  showActiveUsers: boolean;
  /** Only provided to verified moderators. */
  onOpenAnnouncement?: () => void;
  whisperProps: {
    pendingRequests: any[];
    outgoingPending?: any[];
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
  onOpenAnnouncement,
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
          <Button
            data-tour="menu"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label="Open chat menu"
            title="Menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {onOpenAnnouncement && (
            <DropdownMenuItem onClick={onOpenAnnouncement}>
              <Megaphone className="h-4 w-4 mr-2 text-amber-500" />
              Broadcast notice
            </DropdownMenuItem>
          )}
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
            onSelect={() => void quickExit()}
          >
            <ShieldAlert className="h-4 w-4 mr-2" />
            Quick Exit
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
