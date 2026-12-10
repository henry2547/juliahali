import { cn } from "@/lib/utils";

const juliaLogo = "/julia-logo.jpg";

// Earthy, brand-adjacent gradients so avatars stay distinct without the
// off-brand blues/purples.
const PALETTE = [
  "from-teal-500 to-emerald-700",
  "from-amber-500 to-orange-700",
  "from-lime-500 to-green-700",
  "from-rose-500 to-red-700",
  "from-cyan-500 to-teal-700",
  "from-orange-500 to-amber-700",
];

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};

interface UserAvatarProps {
  nickname: string;
  size?: "xs" | "sm" | "md" | "lg";
  isDeleted?: boolean;
  online?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  className?: string;
}

const SIZES = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-xl",
};

export const UserAvatar = ({
  nickname,
  size = "sm",
  isDeleted = false,
  online = false,
  onClick,
  className,
}: UserAvatarProps) => {
  const initials = (nickname || "?").trim().slice(0, 2).toUpperCase();
  const gradient = PALETTE[hash(nickname || "?") % PALETTE.length];
  const Comp = onClick ? "button" : "div";

  return (
    <Comp
      onClick={onClick as never}
      title={onClick ? `View ${nickname}'s profile` : nickname}
      className={cn(
        "relative flex-shrink-0 rounded-full ring-2 ring-background shadow-sm",
        onClick && "cursor-pointer transition-transform hover:scale-105 active:scale-95",
        className
      )}
    >
      {isDeleted ? (
        <span
          className={cn(
            "flex items-center justify-center rounded-full bg-muted overflow-hidden",
            SIZES[size]
          )}
        >
          <img src={juliaLogo} alt="Julia" className="h-full w-full object-cover opacity-60" />
        </span>
      ) : (
        <span
          className={cn(
            "flex items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white",
            gradient,
            SIZES[size]
          )}
        >
          {initials}
        </span>
      )}
      {online && !isDeleted && (
        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-background" />
      )}
    </Comp>
  );
};
