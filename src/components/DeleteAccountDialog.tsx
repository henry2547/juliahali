import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export const DeleteAccountDialog = ({ open, onOpenChange }: Props) => {
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.rpc("delete_account");
      if (error) throw error;

      try {
        await supabase.auth.signOut();
      } catch {
        // ignore
      }

      // Wipe ALL local state including reclaim tokens — account is gone.
      const keysToRemove = Object.keys(localStorage).filter(
        (k) => k.startsWith("julia-hali") || k.startsWith("sb-")
      );
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      sessionStorage.clear();
      sessionStorage.setItem("julia-splash-shown", "1");
      sessionStorage.setItem("julia-hali-account-deleted", "1");
      window.location.replace("/");
    } catch (err) {
      console.error("Delete account failed:", err);
      toast.error("Could not delete account. Please try again.");
      setLoading(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription>
            Your nickname will be released and your past messages will be marked
            as <span className="font-semibold text-destructive">Julia user</span>{" "}
            (deleted). This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={loading}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {loading ? "Deleting…" : "Delete account"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
