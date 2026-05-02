import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Heart, Shield, Clock, Users, Mail } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AboutDialog = ({ open, onOpenChange }: Props) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Heart className="h-5 w-5 text-primary" />
            About Julia Hali
          </DialogTitle>
          <DialogDescription>
            Anonymous, safe, and supportive conversations — built to leave no trace.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] pr-2">
          <div className="space-y-5 text-sm leading-relaxed">
            {/* Mission */}
            <section>
              <h3 className="font-semibold text-base mb-1">Our Mission</h3>
              <p className="text-muted-foreground">
                Julia Hali is a safe space for anyone who needs to be heard without
                fear of judgment. We believe healing conversations should be
                anonymous, gentle, and free — open to anyone with an internet
                connection.
              </p>
            </section>

            {/* Privacy promise */}
            <section className="space-y-2">
              <h3 className="font-semibold text-base">Privacy Promise</h3>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <Shield className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                  <span className="text-muted-foreground">
                    <span className="text-foreground font-medium">Strict anonymity.</span>{" "}
                    No real names, no emails, no phone numbers — ever.
                  </span>
                </li>
                <li className="flex gap-2">
                  <Clock className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                  <span className="text-muted-foreground">
                    <span className="text-foreground font-medium">3-day ephemeral chats.</span>{" "}
                    All messages and nicknames are automatically deleted after 3 days.
                  </span>
                </li>
                <li className="flex gap-2">
                  <Users className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                  <span className="text-muted-foreground">
                    <span className="text-foreground font-medium">Whisper DMs leave no trace.</span>{" "}
                    Direct messages live in memory only — never written to a database.
                  </span>
                </li>
              </ul>
            </section>

            {/* How it works */}
            <section>
              <h3 className="font-semibold text-base mb-2">How It Works</h3>
              <ol className="space-y-2 list-decimal list-inside text-muted-foreground">
                <li>Pick a nickname — it's yours for 3 days, no signup required.</li>
                <li>Choose a themed room that resonates with you.</li>
                <li>Chat openly with the community or whisper privately 1-on-1.</li>
                <li>After 3 days, everything is wiped clean. Fresh start, always.</li>
              </ol>
            </section>

            {/* FAQ */}
            <section>
              <h3 className="font-semibold text-base mb-2">FAQ</h3>
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="q1">
                  <AccordionTrigger className="text-sm">
                    Is Julia Hali really free?
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">
                    Yes — and there are no ads, no tracking pixels, and no accounts to sell.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="q2">
                  <AccordionTrigger className="text-sm">
                    Can someone find out who I am?
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">
                    No. We never collect identifying information. Please don't share personal
                    details (real name, location, contact info) with strangers in chats either.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="q3">
                  <AccordionTrigger className="text-sm">
                    What happens to my chats after 3 days?
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">
                    Messages, your nickname, and reactions all auto-expire and are permanently
                    deleted. There is no archive and no recovery.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="q4">
                  <AccordionTrigger className="text-sm">
                    What if I see something inappropriate?
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">
                    Use the report button on any message. Reported content is reviewed and
                    removed if it violates the community guidelines.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="q5">
                  <AccordionTrigger className="text-sm">
                    Is this a substitute for professional help?
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">
                    No. Julia Hali is a peer-support community, not a clinical service. If
                    you're in crisis, please reach out to a local helpline or a qualified
                    professional.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </section>

            {/* Contact */}
            <section className="pt-1">
              <h3 className="font-semibold text-base mb-2">Contact</h3>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Mail className="h-4 w-4 text-primary" />
                <a
                  href="mailto:hello@juliahali.app"
                  className="underline hover:text-foreground"
                >
                  hello@juliahali.app
                </a>
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                Made with care by Julia Officials.
              </p>
            </section>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};
