import { useRef } from "react";
import { useDrag } from "@use-gesture/react";
import * as Slider from "@radix-ui/react-slider";
import clsx from "clsx";
import { ctl, usePlayback } from "./player";

const label = (r: number) => `${r}×`;

/* 1. Chips: one tap per speed */
export function SpeedChips() {
  const { rate, rates } = usePlayback();
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1">
      {rates.map((r) => (
        <button key={r} onClick={() => ctl.setRate(r)}
          className={clsx("h-12 min-w-14 shrink-0 rounded-xl px-3 font-mono text-sm font-bold tnum transition active:scale-95",
            r === rate ? "bg-accent text-accent-fg" : "bg-surface-2 text-fg")}>
          {label(r)}
        </button>
      ))}
    </div>
  );
}

/* 2. Dial: a 270° arc knob; drag around it */
export function SpeedDial() {
  const { rate, rates } = usePlayback();
  const ref = useRef<HTMLDivElement>(null);
  const idx = Math.max(0, rates.indexOf(rate));
  const sweep = 270, startAng = -135;
  const angFor = (i: number) => startAng + (sweep * i) / Math.max(1, rates.length - 1);
  const bind = useDrag(({ xy: [x, y], event }) => {
    event?.preventDefault();
    const r = ref.current!.getBoundingClientRect();
    let a = (Math.atan2(x - (r.left + r.width / 2), -(y - (r.top + r.height / 2))) * 180) / Math.PI;
    a = Math.max(startAng, Math.min(startAng + sweep, a));
    const i = Math.round(((a - startAng) / sweep) * (rates.length - 1));
    if (rates[i] !== usePlayback.getState().rate) ctl.setRate(rates[i]);
  }, { pointer: { touch: true } });
  const R = 80, C = 100;
  const pt = (deg: number, rr = R) => [C + rr * Math.sin((deg * Math.PI) / 180), C - rr * Math.cos((deg * Math.PI) / 180)];
  const arc = (a0: number, a1: number) => {
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    return `M ${x0} ${y0} A ${R} ${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const [kx, ky] = pt(angFor(idx));
  return (
    <div className="flex items-center gap-4">
      <div ref={ref} {...bind()} style={{ touchAction: "none" }} className="no-select relative h-40 w-40 shrink-0 cursor-grab">
        <svg viewBox="0 0 200 200" className="h-full w-full">
          <path d={arc(startAng, startAng + sweep)} stroke="var(--surface-2)" strokeWidth="18" fill="none" strokeLinecap="round" />
          <path d={arc(startAng, angFor(idx) + 0.01)} stroke="var(--accent)" strokeWidth="18" fill="none" strokeLinecap="round" />
          {rates.map((r, i) => {
            const [tx, ty] = pt(angFor(i), 58);
            return <text key={r} x={tx} y={ty} fontSize="11" textAnchor="middle" dominantBaseline="middle" fill="var(--muted)" fontFamily="var(--font-mono)">{r}</text>;
          })}
          <circle cx={kx} cy={ky} r="13" fill="var(--surface)" stroke="var(--accent)" strokeWidth="4" />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-xl font-bold tnum">{label(rate)}</div>
      </div>
      <p className="text-sm text-muted">Drag around the dial to change speed. Slow speeds help you catch the exact frame an edit starts.</p>
    </div>
  );
}

/* 3. Slider + step buttons */
export function SpeedSlider() {
  const { rate, rates } = usePlayback();
  const idx = Math.max(0, rates.indexOf(rate));
  const step = (d: number) => ctl.setRate(rates[Math.max(0, Math.min(rates.length - 1, idx + d))]);
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
      <button onClick={() => step(-1)} className="h-12 w-12 rounded-xl bg-surface-2 text-2xl font-bold active:scale-95" aria-label="Slower">−</button>
      <div className="flex flex-col gap-2">
        <Slider.Root className="relative flex h-10 w-full touch-none select-none items-center" min={0} max={rates.length - 1} step={1}
          value={[idx]} onValueChange={([i]) => ctl.setRate(rates[i])} aria-label="Speed">
          <Slider.Track className="relative h-3 grow rounded-full bg-surface-2">
            <Slider.Range className="absolute h-full rounded-full bg-accent" />
          </Slider.Track>
          <Slider.Thumb className="block h-8 w-8 rounded-full border-4 border-accent bg-surface shadow" />
        </Slider.Root>
        <div className="flex justify-between font-mono text-[10px] text-muted">
          {rates.map((r) => <span key={r}>{r}</span>)}
        </div>
      </div>
      <button onClick={() => step(1)} className="h-12 w-12 rounded-xl bg-surface-2 text-2xl font-bold active:scale-95" aria-label="Faster">+</button>
    </div>
  );
}
