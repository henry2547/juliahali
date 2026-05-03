import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const PanicButton = () => {
  const handlePanic = async () => {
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
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={handlePanic}
      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      title="Quick Exit — log out"
    >
      <ShieldAlert className="h-5 w-5" />
    </Button>
  );
};
