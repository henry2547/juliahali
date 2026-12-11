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
  ShieldAlert,
  Moon,
  Flame,
  Pin,
  BookOpen,
  Clock,
  MessageSquareDashed,
  Heart,
  Menu,
  ArrowLeft,
  Send,
} from "lucide-react";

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
        q: "How does Julia work?",
        a: "Julia is a fully anonymous chat platform. When you first visit, choose a nickname. You can join themed rooms, send messages, and connect with others — no email or account required.",
      },
      {
        q: "How long does my session last?",
        a: "Your messages are removed automatically after 3 days. Your nickname and recovery key are kept, so you can always come back to it.",
      },
      {
        q: "Can I change my nickname?",
        a: "Yes! Open the ☰ menu on the Rooms page, then tap Settings to change your nickname.",
      },
      {
        q: "Can I log back in?",
        a: "Yes! Your nickname never expires. If your session is still active you'll be logged back in automatically, otherwise restore it with your recovery key.",
      },
    ],
  },
  {
    id: "navigation",
    title: "Navigating the App",
    icon: Menu,
    items: [
      {
        q: "How do I find the menu?",
        a: "Look for the ☰ hamburger icon in the top-right corner. It contains Help, Settings, Theme toggle, and Quick Exit.",
        icon: Menu,
      },
      {
        q: "How do I go back to rooms?",
        a: "Tap the ← arrow in the top-left corner of any chat room to return to the room list.",
        icon: ArrowLeft,
      },
      {
        q: "How do I search messages?",
        a: "In a chat room, tap the 🔍 search icon next to the menu to filter messages by text or nickname.",
        icon: Search,
      },
      {
        q: "How do I send a message?",
        a: "Type your message in the input box at the bottom and tap the send button or press Enter.",
        icon: Send,
      },
    ],
  },
  {
    id: "messaging",
    title: "Messaging Features",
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
        a: "Type @ followed by their nickname. A suggestion list will appear — tap a name to insert the mention. Mentions appear highlighted.",
        icon: AtSign,
      },
      {
        q: "What does the read-time tag mean?",
        a: "Longer messages (40+ words) display a 'X min read' indicator so you know it's a longer post before diving in.",
        icon: Clock,
      },
    ],
  },
  {
    id: "whisper",
    title: "Whisper (Private DMs)",
    icon: MessageSquareDashed,
    items: [
      {
        q: "What are Whispers?",
        a: "Whispers are ephemeral 1-on-1 private chats. Messages are never stored — they disappear the moment you close the chat window.",
        icon: ShieldAlert,
      },
      {
        q: "How do I start a Whisper?",
        a: "Tap on any user's nickname in a chat room to send them a Whisper request. They must accept before you can chat.",
      },
      {
        q: "How do I see my Whisper requests?",
        a: "Tap the 💬 speech bubble icon with a dashed outline next to the search icon. You'll see pending requests and active chats.",
        icon: MessageSquareDashed,
      },
      {
        q: "Are Whispers really private?",
        a: "Yes! Whispers use real-time broadcast only — nothing is saved to any database. When either person closes the chat, the messages are gone forever.",
      },
    ],
  },
  {
    id: "rooms",
    title: "Rooms & Activity",
    icon: Users,
    items: [
      {
        q: "What do the room badges mean?",
        a: "Each room card shows activity levels: 🌙 Quiet, 💬 Active, or 🔥 Busy — based on how many messages were sent in the last hour.",
        icon: Flame,
      },
      {
        q: "What is the @ badge on a room?",
        a: "An @ badge on a room card means someone mentioned your nickname in that room. It clears as soon as you open the room.",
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
        q: "What is Quick Exit?",
        a: "Found in the ☰ menu, Quick Exit instantly redirects you to Google and clears your local session. Use it if you need to leave quickly and privately.",
        icon: ShieldAlert,
      },
      {
        q: "Is my data stored?",
        a: "Messages auto-delete after 3 days. Your nickname and recovery key stay. No email, phone number, or personal data is ever collected.",
      },
    ],
  },
  {
    id: "features",
    title: "More Features",
    icon: Heart,
    items: [
      {
        q: "Dark / Light mode",
        a: "Toggle between light and dark mode from the ☰ menu.",
        icon: Moon,
      },
      {
        q: "Daily Affirmations",
        a: "A positive quote pops up once per day when you visit. Tap the ❤️ heart to save it locally for the session.",
        icon: Heart,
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
      <DialogContent className="sm:max-w-lg max-h-[85vh] p-0 w-[95vw] sm:w-full">
        <DialogHeader className="px-4 sm:px-6 pt-4 sm:pt-6 pb-2">
          <DialogTitle className="text-lg sm:text-xl">Help & Guide</DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Everything you need to know about Julia
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="px-4 sm:px-6 pb-4 sm:pb-6 max-h-[65vh]">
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
                            <item.icon className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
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
