import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export const PanicButton = () => {
  const handlePanic = () => {
    // Clear all local storage related to the app
    const keysToRemove = Object.keys(localStorage).filter(
      (k) => k.startsWith("julia-hali") || k.startsWith("sb-")
    );
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    sessionStorage.clear();

    // Replace current history entry so back button doesn't return here
    window.location.replace("https://www.google.com");
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={handlePanic}
      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      title="Quick Exit — leave immediately"
    >
      <ShieldAlert className="h-5 w-5" />
    </Button>
  );
};
