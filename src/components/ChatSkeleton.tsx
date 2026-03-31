import { Skeleton } from "@/components/ui/skeleton";

export const ChatSkeleton = () => {
  return (
    <div className="py-4 max-w-4xl mx-auto space-y-3 animate-pulse">
      {/* Received message */}
      <div className="flex flex-col items-start gap-1">
        <Skeleton className="h-3 w-16 rounded" />
        <Skeleton className="h-12 w-[65%] rounded-lg rounded-bl-sm" />
      </div>
      {/* Sent message */}
      <div className="flex flex-col items-end gap-1">
        <Skeleton className="h-10 w-[55%] rounded-lg rounded-br-sm" />
      </div>
      {/* Received */}
      <div className="flex flex-col items-start gap-1">
        <Skeleton className="h-3 w-20 rounded" />
        <Skeleton className="h-16 w-[70%] rounded-lg rounded-bl-sm" />
      </div>
      {/* Sent */}
      <div className="flex flex-col items-end gap-1">
        <Skeleton className="h-8 w-[40%] rounded-lg rounded-br-sm" />
      </div>
      {/* Received */}
      <div className="flex flex-col items-start gap-1">
        <Skeleton className="h-3 w-14 rounded" />
        <Skeleton className="h-10 w-[50%] rounded-lg rounded-bl-sm" />
      </div>
      {/* Sent */}
      <div className="flex flex-col items-end gap-1">
        <Skeleton className="h-14 w-[60%] rounded-lg rounded-br-sm" />
      </div>
    </div>
  );
};
