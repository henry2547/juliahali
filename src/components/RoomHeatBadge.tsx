import { cn } from "@/lib/utils";
import { HeatLevel, heatConfig } from "@/utils/roomThemes";

interface RoomHeatBadgeProps {
  heat: HeatLevel;
  className?: string;
}

export const RoomHeatBadge = ({ heat, className }: RoomHeatBadgeProps) => {
  const config = heatConfig[heat];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", config.color, className)}>
      <span>{config.emoji}</span>
      <span>{config.label}</span>
    </span>
  );
};
