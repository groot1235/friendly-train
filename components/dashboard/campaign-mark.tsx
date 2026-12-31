const colors = [
  "bg-sky-100 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "bg-orange-100 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300",
  "bg-violet-100 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300",
  "bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300",
  "bg-teal-100 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300",
  "bg-indigo-100 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
];

export function CampaignMark({
  name,
  small = false,
}: {
  name: string;
  small?: boolean;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  const color =
    colors[
      Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) %
        colors.length
    ];
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-full font-semibold tracking-tight ring-1 ring-black/5 ring-inset ${color} ${small ? "size-5 text-[9px]" : "size-8 text-xs"}`}
    >
      {initials}
    </span>
  );
}
