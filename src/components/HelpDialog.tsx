import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  MessageSquare,
  Shield,
  Users,
  AtSign,
  Reply,
  SmilePlus,
  Flag,
  Search,
  Bell,
  ShieldAlert,
  Moon,
  Flame,
  Pin,
  BookOpen,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface HelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const helpSections = [
  {
    id: "getting-started",
    title: "Getting Started",
    icon: BookOpen,
    items: [
      {
        q: "How does Julia Hali work?",
        a: "Julia Hali is a fully anonymous chat platform. When you first visit, a random nickname is generated for you. You can join themed rooms, send messages, and connect with others — no email or account required.",
      },
      {
        q: "How long does my session last?",
        a: "Your nickname and messages are kept for 3 days. After that, they're automatically removed to protect your privacy.",
      },
      {
        q: "Can I change my nickname?",
        a: "Yes! Tap the ⚙️ Settings icon on the Rooms page, then enter a new nickname under the Account tab.",
      },
    ],
  },
  {
    id: "messaging",
    title: "Messaging",
    icon: MessageSquare,
    items: [
      {
        q: "How do I reply to a message?",
        a: "On mobile, swipe right on a message to reply. On desktop, the reply option appears when you interact with a message.",
        icon: Reply,
      },
      {
        q: "How do I react to a message?",
        a: "Long-press (mobile) or double-click / right-click (desktop) on any message to open the emoji reaction picker.",
        icon: SmilePlus,
      },
      {
        q: "How do I mention someone?",
        a: "Type @ followed by their nickname. A suggestion list will appear — tap a name to insert the mention. Mentions appear in blue.",
        icon: AtSign,
      },
      {
        q: "What does the read-time tag mean?",
        a: "Longer messages (40+ words) display a 'X min read' indicator so you know it's a longer post before diving in.",
        icon: Clock,
      },
      {
        q: "How do I search messages?",
        a: "Tap the 🔍 Search icon in the chat header to filter messages by text or nickname.",
        icon: Search,
      },
    ],
  },
  {
    id: "rooms",
    title: "Rooms & Navigation",
    icon: Users,
    items: [
      {
        q: "What do the room badges mean?",
        a: "Each room card shows activity levels: 🌙 Quiet, 💬 Active, or 🔥 Busy — based on how many messages were sent in the last hour.",
        icon: Flame,
      },
      {
        q: "What is the red dot on a room?",
        a: "A pulsing red dot means someone mentioned your nickname in that room. It clears when you enter the room.",
      },
      {
        q: "What are pinned announcements?",
        a: "Some rooms have a pinned message at the top with guidelines or positive affirmations. You can dismiss it by tapping ✕.",
        icon: Pin,
      },
    ],
  },
  {
    id: "safety",
    title: "Privacy & Safety",
    icon: Shield,
    items: [
      {
        q: "How do I report a message?",
        a: "Hover over (desktop) or long-press (mobile) a message from another user, then tap the 🚩 flag icon. Select a reason and submit.",
        icon: Flag,
      },
      {
        q: "What happens to reported messages?",
        a: "Messages with 2+ reports are automatically blurred. Other users must tap 'Flagged — tap to reveal' to see the content.",
      },
      {
        q: "What is the Quick Exit (Panic Button)?",
        a: "The 🛡️ shield icon in the header instantly redirects you to Google and clears your local session. Use it if you need to leave quickly and privately.",
        icon: ShieldAlert,
      },
      {
        q: "Is my data stored?",
        a: "Messages and nicknames auto-delete after 3 days. No email, phone number, or personal data is ever collected.",
      },
    ],
  },
  {
    id: "features",
    title: "More Features",
    icon: Moon,
    items: [
      {
        q: "Dark mode",
        a: "Toggle between light and dark mode using the 🌙/☀️ icon in the header.",
      },
      {
        q: "Notifications",
        a: "Tap the 🔔 Bell icon in a chat room to enable browser notifications for new messages.",
        icon: Bell,
      },
      {
        q: "Keyboard shortcuts",
        a: "• Enter — Send message\n• Escape — Cancel reply\n• @ — Open mention suggestions",
      },
    ],
  },
];

export const HelpDialog = ({ open, onOpenChange }: HelpDialogProps) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] p-0">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle className="text-xl">Help & Guide</DialogTitle>
          <DialogDescription>
            Everything you need to know about Julia Hali
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="px-6 pb-6 max-h-[65vh]">
          <Accordion type="multiple" defaultValue={["getting-started"]} className="w-full">
            {helpSections.map((section) => (
              <AccordionItem key={section.id} value={section.id}>
                <AccordionTrigger className="hover:no-underline">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <section.icon className="h-4 w-4 text-primary" />
                    {section.title}
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-4 pl-1">
                    {section.items.map((item, i) => (
                      <div key={i} className="space-y-1">
                        <p className="text-sm font-medium flex items-center gap-1.5">
                          {"icon" in item && item.icon && (
                            <item.icon className="h-3.5 w-3.5 text-muted-foreground" />
                          )}
                          {item.q}
                        </p>
                        <p className="text-sm text-muted-foreground whitespace-pre-line leading-relaxed">
                          {item.a}
                        </p>
                      </div>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};
