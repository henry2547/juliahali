import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { quickExit } from "@/utils/quickExit";

export const PanicButton = () => {
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => void quickExit()}
      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      title="Quick Exit — wipe this session"
    >
      <ShieldAlert className="h-5 w-5" />
    </Button>
  );
};
