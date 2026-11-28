import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { motion } from "motion/react";

/* colour per move, stable by name, from a small fixed set that reads on both themes */
const HUES = [212, 28, 152, 280, 346, 48, 188, 100];
export const moveColor = (name: string, moves: string[]) => {
  const i = Math.max(0, moves.indexOf(name));
  return `hsl(${HUES[i % HUES.length]} 80% 55%)`;
};

export function Segmented<T extends string>({ value, onChange, items, label }: {
  value: T; onChange: (v: T) => void; items: { id: T; name: string }[]; label: string;
}) {
  return (
    <ToggleGroup.Root type="single" value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label}
      className="grid rounded-xl bg-surface-2 p-1" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((it) => (
        <ToggleGroup.Item key={it.id} value={it.id}
          className="relative h-10 whitespace-nowrap rounded-lg px-1 text-sm font-semibold text-muted data-[state=on]:text-fg">
          {value === it.id && (
            <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-lg bg-surface shadow-sm"
              transition={{ type: "spring", bounce: 0.15, duration: 0.35 }} />
          )}
          <span className="relative">{it.name}</span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

