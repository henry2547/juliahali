import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useNotificationPrefs } from "@/hooks/useNotificationPrefs";
import { useNotifications } from "@/hooks/useNotifications";
import { Bell, Volume2, Type, KeyRound } from "lucide-react";
import { ReclaimKeyDialog } from "@/components/ReclaimKeyDialog";
import {
  getReclaimToken,
  setReclaimToken,
  generateReclaimToken,
} from "@/utils/reclaimToken";
import { bindReclaimKey } from "@/utils/reclaimAccount";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: any;
  onUserUpdate: (user: any) => void;
}

export const SettingsDialog = ({ open, onOpenChange, currentUser, onUserUpdate }: SettingsDialogProps) => {
  const [newNickname, setNewNickname] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [showKeyDialog, setShowKeyDialog] = useState(false);
  const [keyLoading, setKeyLoading] = useState(false);
  const { prefs, update } = useNotificationPrefs();
  const { permission, requestPermission, isSupported } = useNotifications();

  const handleShowRecoveryKey = async () => {
    if (!currentUser?.nickname) return;
    setKeyLoading(true);
    try {
      let key = getReclaimToken(currentUser.nickname);
      if (!key) {
        key = generateReclaimToken();
        const bound = await bindReclaimKey(currentUser.id, key);
        if (!bound.ok) throw new Error(bound.error ?? "Could not bind recovery key");
        setReclaimToken(currentUser.nickname, key);
      }
      setRecoveryKey(key);
      setShowKeyDialog(true);
    } catch (error) {
      console.error("Could not prepare recovery key:", error);
      toast.error("Could not prepare your recovery key");
    } finally {
      setKeyLoading(false);
    }
  };

  const handleDesktopToggle = async (checked: boolean) => {
    if (checked && permission !== "granted") {
      const ok = await requestPermission();
      if (!ok) return;
    }
    update({ desktop: checked });
  };

  const handleNicknameChange = async () => {
    if (!newNickname.trim()) {
      toast.error("Please enter a nickname");
      return;
    }

    if (newNickname.length < 3 || newNickname.length > 20) {
      toast.error("Nickname must be 3-20 characters");
      return;
    }

    setIsLoading(true);

    try {
      // Check if new nickname is available
      const { data: existingNickname } = await supabase
        .from("active_nicknames")
        .select("*")
        .eq("nickname", newNickname.trim())
        .single();

      if (existingNickname) {
        toast.error("This nickname is already taken");
        setIsLoading(false);
        return;
      }

      // Delete old nickname lock
      await supabase
        .from("active_nicknames")
        .delete()
        .eq("nickname", currentUser.nickname);

      // Update user nickname
      const { data: updatedUser, error: updateError } = await supabase
        .from("users")
        .update({ nickname: newNickname.trim() })
        .eq("id", currentUser.id)
        .select()
        .single();

      if (updateError) throw updateError;

      // Create new nickname lock
      await supabase
        .from("active_nicknames")
        .insert({
          nickname: newNickname.trim(),
          user_id: currentUser.id,
        });

      // Keep the same recovery key bound to the renamed nickname on this device
      const carriedKey = getReclaimToken(currentUser.nickname);
      if (carriedKey) setReclaimToken(newNickname.trim(), carriedKey);

      onUserUpdate(updatedUser);
      toast.success("Nickname updated successfully");
      setNewNickname("");
      onOpenChange(false);
    } catch (error) {
      console.error("Error updating nickname:", error);
      toast.error("Failed to update nickname");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Manage your account and preferences
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="account" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="account">Account</TabsTrigger>
            <TabsTrigger value="notifications">Alerts</TabsTrigger>
            <TabsTrigger value="guidelines">Rules</TabsTrigger>
          </TabsList>

          <TabsContent value="account" className="space-y-4">
            <div className="space-y-2">
              <Label>Current Nickname</Label>
              <p className="text-sm font-medium">{currentUser?.nickname}</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-nickname">New Nickname</Label>
              <Input
                id="new-nickname"
                placeholder="Enter new nickname"
                value={newNickname}
                onChange={(e) => setNewNickname(e.target.value)}
                maxLength={20}
                disabled={isLoading}
              />
            </div>

            <Button
              onClick={handleNicknameChange}
              disabled={isLoading || !newNickname.trim()}
              className="w-full"
            >
              {isLoading ? "Updating..." : "Update Nickname"}
            </Button>

            <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                <Label className="font-medium">Recovery key</Label>
              </div>
              <p className="text-xs text-muted-foreground">
                A 64-character key bound to this nickname. Download it to restore your account
                on another device.
              </p>
              <Button
                variant="outline"
                className="w-full"
                onClick={handleShowRecoveryKey}
                disabled={keyLoading}
              >
                {keyLoading ? "Preparing..." : "View & download key"}
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="notifications" className="space-y-4">
            <div className="flex items-start justify-between gap-4 p-3 rounded-lg border bg-muted/30">
              <div className="flex gap-3 min-w-0">
                <Volume2 className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                <div className="min-w-0">
                  <Label className="font-medium">Notification sound</Label>
                  <p className="text-xs text-muted-foreground">Soft chime when a message arrives in the background.</p>
                </div>
              </div>
              <Switch checked={prefs.sound} onCheckedChange={(v) => update({ sound: v })} />
            </div>

            <div className="flex items-start justify-between gap-4 p-3 rounded-lg border bg-muted/30">
              <div className="flex gap-3 min-w-0">
                <Type className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                <div className="min-w-0">
                  <Label className="font-medium">Tab title flashing</Label>
                  <p className="text-xs text-muted-foreground">Flash unread count in the browser tab title.</p>
                </div>
              </div>
              <Switch checked={prefs.titleFlash} onCheckedChange={(v) => update({ titleFlash: v })} />
            </div>

            <div className="flex items-start justify-between gap-4 p-3 rounded-lg border bg-muted/30">
              <div className="flex gap-3 min-w-0">
                <Bell className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                <div className="min-w-0">
                  <Label className="font-medium">Desktop notifications</Label>
                  <p className="text-xs text-muted-foreground">
                    {isSupported
                      ? permission === "denied"
                        ? "Blocked in browser settings."
                        : "Notify me of new messages when I'm not in the app."
                      : "Not supported in this browser."}
                  </p>
                </div>
              </div>
              <Switch
                checked={prefs.desktop && permission !== "denied"}
                disabled={!isSupported || permission === "denied"}
                onCheckedChange={handleDesktopToggle}
              />
            </div>
          </TabsContent>

          <TabsContent value="guidelines" className="space-y-3 max-h-96 overflow-y-auto">
            <div>
              <h4 className="font-medium mb-1">🤝 Be Respectful</h4>
              <p className="text-sm text-muted-foreground">Treat everyone with kindness and empathy.</p>
            </div>
            <div>
              <h4 className="font-medium mb-1">🔒 Stay Anonymous</h4>
              <p className="text-sm text-muted-foreground">Don't share personal information.</p>
            </div>
            <div>
              <h4 className="font-medium mb-1">💬 Keep it Supportive</h4>
              <p className="text-sm text-muted-foreground">This is a safe space for open conversations.</p>
            </div>
            <div>
              <h4 className="font-medium mb-1">⚠️ No Spam or Abuse</h4>
              <p className="text-sm text-muted-foreground">Don't flood chats with repeated messages.</p>
            </div>
            <div>
              <h4 className="font-medium mb-1">🛡️ Report Issues</h4>
              <p className="text-sm text-muted-foreground">Use the report function for inappropriate content.</p>
            </div>
            <div>
              <h4 className="font-medium mb-1">⏰ Temporary Chats</h4>
              <p className="text-sm text-muted-foreground">Messages delete after 3 days.</p>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
      </Dialog>
      <ReclaimKeyDialog
        open={showKeyDialog}
        onOpenChange={setShowKeyDialog}
        nickname={currentUser?.nickname ?? ""}
        token={recoveryKey ?? ""}
      />
    </>
  );
};