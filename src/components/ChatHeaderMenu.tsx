import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Menu, HelpCircle, Search, Users, Moon, Sun } from "lucide-react";
import { PanicButton } from "@/components/PanicButton";
import { WhisperInbox } from "@/components/WhisperInbox";
import { useTheme } from "next-themes";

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
      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onToggleSearch} title="Search messages">
        <Search className="h-4 w-4" />
      </Button>
      <WhisperInbox {...whisperProps} />

      {/* Hamburger for the rest */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8">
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
          <DropdownMenuItem onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? (
              <Sun className="h-4 w-4 mr-2" />
            ) : (
              <Moon className="h-4 w-4 mr-2" />
            )}
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <div className="p-0">
              <PanicButton />
              <span className="ml-2 text-sm">Quick Exit</span>
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
