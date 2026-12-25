import { motion } from "framer-motion";
import type { ReactNode } from "react";

export const EASE = [0.16, 1, 0.3, 1] as const;

export function PageHeader({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="ed-section-header">
      <div>
        <h1 className="font-display text-3xl font-bold lowercase sm:text-4xl">{title}</h1>
        <p className="mt-1.5 text-xs" style={{ color: "var(--ed-sub)" }}>
          {children}
        </p>
      </div>
      {action}
    </div>
  );
}

/** A row of plain readings split by hairlines. */
export function Readings({ items }: { items: { label: string; value: string; sub: string }[] }) {
  return (
    <dl className="grid grid-cols-3 border-y" style={{ borderColor: "var(--ed-grid)" }}>
      {items.map((item, i) => (
        <div
          key={item.label}
          className={`px-5 py-5 ${i > 0 ? "border-l" : ""}`}
          style={{ borderColor: "var(--ed-grid)" }}
        >
          <dt className="text-xs font-medium" style={{ color: "var(--ed-sub)" }}>
            {item.label}
          </dt>
          <dd className="font-mono-data mt-1.5 text-2xl font-bold">{item.value}</dd>
          <dd className="mt-1 text-[11px]" style={{ color: "var(--ed-faint)" }}>
            {item.sub}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Switch({
  on,
  onChange,
  label,
  disabled,
  tone = "var(--ed-accent)",
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
  disabled?: boolean;
  tone?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40"
      style={{
        backgroundColor: on ? tone : "var(--ed-surface-border)",
        justifyContent: on ? "flex-end" : "flex-start",
      }}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 520, damping: 34 }}
        className="h-5 w-5 rounded-full"
        style={{ backgroundColor: "var(--ed-bg)" }}
      />
    </button>
  );
}

export const signed = (value: number, digits = 1) => {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return text;
  return `${value > 0 ? "+" : "−"}${text}`;
};
