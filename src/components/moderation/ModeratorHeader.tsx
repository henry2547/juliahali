import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Flag, LayoutDashboard, LogOut, ScrollText, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/moderation-panel", label: "Moderation", icon: ShieldCheck },
  { to: "/logs", label: "Logs", icon: ScrollText },
  { to: "/moderation", label: "Classic", icon: Flag },
];

/** Pill navigation shared by every moderator screen. */
export const ModeratorNav = () => {
  const { pathname } = useLocation();
  return (
    <nav className="flex items-center gap-1 overflow-x-auto">
      {LINKS.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap",
            pathname === to
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <Icon className="h-3.5 w-3.5" />
          {label}
        </Link>
      ))}
    </nav>
  );
};

interface Props {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

/** Sticky header with the moderator nav, per-page actions and sign out. */
export const ModeratorHeader = ({ title, subtitle, actions }: Props) => {
  const navigate = useNavigate();

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 p-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="rounded-xl bg-primary/10 p-1.5">
            <ShieldCheck className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="font-semibold leading-none truncate">{title}</h1>
            {subtitle && (
              <p className="text-[11px] text-muted-foreground truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {actions}
          <Button variant="ghost" size="icon" onClick={signOut} title="Sign out">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-3 pb-2">
        <ModeratorNav />
      </div>
    </header>
  );
};
