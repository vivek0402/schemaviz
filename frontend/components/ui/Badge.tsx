interface BadgeProps {
  variant: "pk" | "fk" | "nullable" | "default";
  label?: string;
}

const VARIANTS: Record<BadgeProps["variant"], string> = {
  pk: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400",
  fk: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400",
  nullable: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
  default: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
};

const DEFAULT_LABELS: Record<BadgeProps["variant"], string> = {
  pk: "PK",
  fk: "FK",
  nullable: "NULL",
  default: "DEF",
};

export default function Badge({ variant, label }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded px-1 py-0.5 text-[10px] font-semibold leading-none ${VARIANTS[variant]}`}
    >
      {label ?? DEFAULT_LABELS[variant]}
    </span>
  );
}
