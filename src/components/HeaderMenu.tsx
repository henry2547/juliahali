import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Menu, HelpCircle, Settings, Moon, Sun } from "lucide-react";
import { PanicButton } from "@/components/PanicButton";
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
  );
};
