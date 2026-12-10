import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Shield, Heart, Eye, MessageSquareWarning } from "lucide-react";

interface CommunityGuidelinesProps {
  onAccept: () => void;
}

const guidelines = [
  { icon: Heart, title: "Be Kind & Respectful", desc: "Treat everyone with dignity. No hate speech, bullying, or harassment." },
  { icon: Eye, title: "Protect Privacy", desc: "Never share personal information — yours or anyone else's." },
  { icon: MessageSquareWarning, title: "No Harmful Content", desc: "No violence, self-harm encouragement, or illegal activity." },
  { icon: Shield, title: "Report, Don't Retaliate", desc: "Use the report feature for harmful messages. We handle the rest." },
];

export const CommunityGuidelines = ({ onAccept }: CommunityGuidelinesProps) => {
  const [agreed, setAgreed] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-h-[90dvh] w-full max-w-md space-y-5 overflow-y-auto rounded-2xl border bg-card p-5 shadow-lg animate-fade-in sm:space-y-6 sm:p-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/10 mb-2">
            <Shield className="h-7 w-7 text-primary" />
          </div>
          <h2 className="text-xl font-bold">Community Guidelines</h2>
          <p className="text-sm text-muted-foreground">
            This is a safe, anonymous space. Please read and agree before continuing.
          </p>
        </div>

        <div className="space-y-3">
          {guidelines.map((g) => (
            <div key={g.title} className="flex gap-3 items-start p-3 rounded-lg bg-muted/50">
              <g.icon className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold">{g.title}</p>
                <p className="text-xs text-muted-foreground">{g.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-start gap-3 p-3 rounded-lg border bg-muted/30">
          <Checkbox
            id="agree"
            checked={agreed}
            onCheckedChange={(checked) => setAgreed(checked === true)}
            className="mt-0.5"
          />
          <label htmlFor="agree" className="text-sm cursor-pointer leading-snug">
            I understand and agree to follow these community guidelines. Violations may result in being silenced.
          </label>
        </div>

        <Button
          className="w-full"
          disabled={!agreed}
          onClick={onAccept}
        >
          Enter the Community
        </Button>
      </div>
    </div>
  );
};
