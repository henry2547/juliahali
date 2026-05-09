import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import bannedArt from "@/assets/banned-screen.jpg";

interface Props {
  reason?: string;
}

const BannedScreen = ({ reason }: Props) => {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try {
      // Wipe all local traces (including reclaim tokens) so the ban is final.
      Object.keys(localStorage)
        .filter((k) => k.startsWith("julia-hali"))
        .forEach((k) => localStorage.removeItem(k));
      await supabase.auth.signOut();
    } finally {
      navigate("/", { replace: true });
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background px-6 py-10 text-center overflow-y-auto">
      <div className="max-w-sm w-full mx-auto flex flex-col items-center gap-6">
        <img
          src={bannedArt}
          alt=""
          width={1024}
          height={1024}
          className="w-48 h-48 sm:w-56 sm:h-56 rounded-3xl object-cover shadow-xl ring-1 ring-border"
        />
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Your access has been paused
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {reason ??
              "A moderator has restricted this account. Julia is a space for kindness — if you believe this was a mistake, please take a breath, sign out, and start fresh tomorrow."}
          </p>
        </div>
        <div className="w-full flex flex-col gap-2 pt-2">
          <Button onClick={handleSignOut} className="w-full" size="lg">
            Sign out
          </Button>
          <p className="text-[11px] text-muted-foreground">
            All local data on this device will be cleared.
          </p>
        </div>
      </div>
    </div>
  );
};

export default BannedScreen;
