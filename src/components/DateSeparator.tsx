interface DateSeparatorProps {
  date: string;
}

export const DateSeparator = ({ date }: DateSeparatorProps) => {
  return (
    <div className="flex justify-center my-4">
      <div className="bg-muted px-3 py-1 rounded-full shadow-sm">
        <span className="text-xs font-medium text-muted-foreground">{date}</span>
      </div>
    </div>
  );
};