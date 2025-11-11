import { format, isToday, isYesterday, differenceInDays } from "date-fns";

export const formatMessageDate = (date: Date): string => {
  if (isToday(date)) {
    return "Today";
  }
  
  if (isYesterday(date)) {
    return "Yesterday";
  }
  
  const daysAgo = differenceInDays(new Date(), date);
  if (daysAgo === 2) {
    return format(date, "EEEE"); // Day name (e.g., "Monday")
  }
  
  if (daysAgo < 7) {
    return format(date, "EEEE"); // Day name for last week
  }
  
  return format(date, "MMMM d, yyyy"); // Full date for older messages
};

export const formatMessageTime = (date: Date): string => {
  return format(date, "h:mm a");
};

export const shouldShowDateSeparator = (
  currentMessage: Date,
  previousMessage: Date | null
): boolean => {
  if (!previousMessage) return true;
  
  return (
    format(currentMessage, "yyyy-MM-dd") !== format(previousMessage, "yyyy-MM-dd")
  );
};