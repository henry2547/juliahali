import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Eraser,
  KeyRound,
  LogOut,
  ShieldAlert,
  Trash2,
  UserX,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DeleteAccountDialog } from "@/components/DeleteAccountDialog";
import { usePageMeta } from "@/hooks/usePageMeta";
import { clearLocalChatData, countLocalChatData } from "@/utils/localData";
import { quickExit } from "@/utils/quickExit";
import { toast } from "sonner";

const PanicControls = () => {
  const navigate = useNavigate();
  const [cachedEntries, setCachedEntries] = useState(0);
  const [forgetKeys, setForgetKeys] = useState(false);
  const [nickname, setNickname] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  usePageMeta(
    "Panic controls · Julia",
    "Emergency controls to clear local chat history and reset your Julia session."
  );

  useEffect(() => {
    setCachedEntries(countLocalChatData(forgetKeys));
  }, [forgetKeys]);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("users")
        .select("nickname")
        .eq("auth_uid", user.id)
        .maybeSingle();
      setNickname(data?.nickname ?? null);
    })();
  }, []);

  const handleClear = () => {
    const { keysRemoved } = clearLocalChatData(forgetKeys);
    setCachedEntries(countLocalChatData(forgetKeys));
    toast.success(
      keysRemoved > 0
        ? `Cleared ${keysRemoved} local ${keysRemoved === 1 ? "entry" : "entries"}`
        : "Nothing cached on this device"
    );
  };

  const handleReset = async () => {
    clearLocalChatData(forgetKeys);
    toast.success("Session reset");
    await quickExit();
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="max-w-2xl mx-auto flex items-center gap-2 p-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} title="Back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-destructive/10 p-1.5">
              <ShieldAlert className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <h1 className="font-semibold leading-none">Panic controls</h1>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Leave no trace on this device
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-3 sm:p-4 space-y-3">
        <Card className="border-destructive/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Eraser className="h-4 w-4 text-destructive" /> Clear local chat history
            </CardTitle>
            <CardDescription className="text-xs">
              Removes drafts, saved bookmarks, affirmations, preferences and cached chat state
              stored in this browser. Messages already in the rooms are not affected.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            <p className="text-xs text-muted-foreground">
              {cachedEntries} local {cachedEntries === 1 ? "entry" : "entries"} cached
              {nickname ? ` · signed in as ${nickname}` : ""}
            </p>
            <div className="flex items-start gap-2">
              <Checkbox
                id="forget-keys"
                checked={forgetKeys}
                onCheckedChange={(v) => setForgetKeys(v === true)}
              />
              <Label htmlFor="forget-keys" className="text-xs font-normal leading-snug">
                Also forget saved recovery keys on this device (you will need your key file to
                return to this nickname)
              </Label>
            </div>
            <Button variant="destructive" className="w-full" onClick={handleClear}>
              <Eraser className="h-4 w-4 mr-1.5" /> Clear local data now
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <LogOut className="h-4 w-4 text-primary" /> Reset session
            </CardTitle>
            <CardDescription className="text-xs">
              Signs you out, wipes this device's session and returns to the nickname screen.
              Recovery keys are kept unless you ticked the box above.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Button variant="outline" className="w-full" onClick={() => void handleReset()}>
              <LogOut className="h-4 w-4 mr-1.5" /> Quick exit & reset
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" /> Restore on another device
            </CardTitle>
            <CardDescription className="text-xs">
              Keep your recovery key somewhere safe — it is the only way back to your nickname.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0 flex flex-col sm:flex-row gap-2">
            <Button variant="outline" className="flex-1" onClick={() => navigate("/recovery")}>
              <KeyRound className="h-4 w-4 mr-1.5" /> Use a recovery key
            </Button>
          </CardContent>
        </Card>

        <Card className="border-destructive/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <UserX className="h-4 w-4 text-destructive" /> Delete account
            </CardTitle>
            <CardDescription className="text-xs">
              Permanently releases your nickname and anonymises your past messages.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Button
              variant="ghost"
              className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4 mr-1.5" /> Delete my account
            </Button>
          </CardContent>
        </Card>
      </main>

      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </div>
  );
};

export default PanicControls;
