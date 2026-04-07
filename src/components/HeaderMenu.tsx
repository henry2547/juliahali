import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Menu, HelpCircle, Settings, Moon, Sun, ShieldAlert } from "lucide-react";
import { useTheme } from "next-themes";

interface HeaderMenuProps {
  onShowHelp: () => void;
  onShowSettings?: () => void;
  showSettings?: boolean;
}

export const HeaderMenu = ({ onShowHelp, onShowSettings, showSettings = false }: HeaderMenuProps) => {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8">
          <Menu className="h-5 w-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={onShowHelp}>
          <HelpCircle className="h-4 w-4 mr-2" />
          Help & Guide
        </DropdownMenuItem>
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
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={() => {
            const keysToRemove = Object.keys(localStorage).filter(
              (k) => k.startsWith("julia-hali") || k.startsWith("sb-")
            );
            keysToRemove.forEach((k) => localStorage.removeItem(k));
            sessionStorage.clear();
            window.location.replace("https://www.google.com");
          }}
        >
          <ShieldAlert className="h-4 w-4 mr-2" />
          Quick Exit
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
