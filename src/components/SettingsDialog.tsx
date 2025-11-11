import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: any;
  onUserUpdate: (user: any) => void;
}

export const SettingsDialog = ({ open, onOpenChange, currentUser, onUserUpdate }: SettingsDialogProps) => {
  const [newNickname, setNewNickname] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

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

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      toast.success("Logged out successfully");
      navigate("/");
    } catch (error) {
      console.error("Error logging out:", error);
      toast.error("Failed to log out");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Manage your account and preferences
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="account" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="account">Account</TabsTrigger>
            <TabsTrigger value="guidelines">Guidelines</TabsTrigger>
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

            <div className="pt-4 border-t">
              <Button variant="destructive" onClick={handleLogout} className="w-full">
                Logout
              </Button>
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
  );
};