import { useRef, useState } from "react";
import { useDrag } from "@use-gesture/react";
import { motion, useMotionValue, useTransform } from "motion/react";
import clsx from "clsx";
import { ChevronsLeft, ChevronsRight, Pause, Play, StepBack, StepForward, Rewind, FastForward } from "lucide-react";
import { ctl, usePlayback } from "./player";
import { fmt, useStore } from "./store";

const big =
  "flex h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-surface-2 text-fg active:scale-95 active:bg-line transition";

function PlayButton({ className }: { className?: string }) {
  const playing = usePlayback((s) => s.playing);
  return (
    <button aria-label={playing ? "Pause" : "Play"} onClick={ctl.toggle}
      className={clsx("flex items-center justify-center rounded-full bg-accent text-accent-fg active:scale-95 transition", className)}>
      {playing ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" className="translate-x-0.5" />}
    </button>
  );
}

/* 1. Big buttons: fixed jumps, frame steps */
export function ButtonsPad() {
  const { smallJump: sj, bigJump: bj } = useStore((s) => s.settings);
  const Btn = ({ dt, frames, children, label }: { dt?: number; frames?: number; children: React.ReactNode; label: string }) => (
    <button className={big} aria-label={label} onClick={() => (frames ? ctl.frame(frames) : ctl.nudge(dt!))}>
      {children}
      <span className="text-[11px] font-medium text-muted">{label}</span>
    </button>
  );
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-4 gap-2">
        <Btn dt={-bj} label={`-${bj}s`}><Rewind size={20} /></Btn>
        <Btn dt={-sj} label={`-${sj}s`}><ChevronsLeft size={22} /></Btn>
        <Btn dt={sj} label={`+${sj}s`}><ChevronsRight size={22} /></Btn>
        <Btn dt={bj} label={`+${bj}s`}><FastForward size={20} /></Btn>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <Btn frames={-1} label="1 frame back"><StepBack size={22} /></Btn>
        <PlayButton className="h-20 w-20" />
        <Btn frames={1} label="1 frame on"><StepForward size={22} /></Btn>
      </div>
    </div>
  );
}

/* 2. Jog wheel: turn it like a DJ platter. Inner ring = fine (1 turn = 1 s), outer = coarse (1 turn = 10 s). */
export function JogWheel() {
  const rot = useMotionValue(0);
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  const perTurn = useRef(1);
  const [mode, setMode] = useState<"fine" | "coarse">("fine");
  const fps = useStore((s) => s.fps);
  const { wheelFine, wheelCoarse } = useStore((s) => s.settings);
  const negRot = useTransform(rot, (r) => -r * 0.2);

  const angleOf = (x: number, y: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.atan2(y - (r.top + r.height / 2), x - (r.left + r.width / 2));
  };
  const bind = useDrag(({ first, last: end, xy: [x, y], event }) => {
    event?.preventDefault();
    const a = angleOf(x, y);
    if (first) {
      const r = ref.current!.getBoundingClientRect();
      const dist = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) / (r.width / 2);
      const { wheelFine, wheelCoarse } = useStore.getState().settings;
      perTurn.current = dist > 0.78 ? wheelCoarse : wheelFine;
      setMode(dist > 0.78 ? "coarse" : "fine");
      ctl.pause();
      last.current = a;
      return;
    }
    if (last.current === null) return;
    let d = a - last.current;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    last.current = end ? null : a;
    rot.set(rot.get() + (d * 180) / Math.PI);
    ctl.nudge((d / (2 * Math.PI)) * perTurn.current);
  }, { pointer: { touch: true } });

  const ticks = Array.from({ length: 60 });
  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={ref} {...bind()} style={{ touchAction: "none" }}
        className="no-select relative aspect-square w-[min(78vw,320px)] cursor-grab rounded-full bg-surface-2 active:cursor-grabbing">
        <motion.div style={{ rotate: rot }} className="absolute inset-0">
          {ticks.map((_, i) => (
            <span key={i} className={clsx("absolute left-1/2 top-0 h-full w-px origin-center", i % 5 ? "opacity-30" : "opacity-80")}
              style={{ transform: `translateX(-50%) rotate(${i * 6}deg)` }}>
              <span className="block h-[7%] w-full bg-fg" />
            </span>
          ))}
        </motion.div>
        <div className="absolute inset-[22%] rounded-full border border-line bg-surface">
          <motion.div style={{ rotate: negRot }} className="absolute inset-0">
            <span className="absolute left-1/2 top-2 h-3 w-1 -translate-x-1/2 rounded bg-accent" />
          </motion.div>
          <div className="absolute inset-0 flex items-center justify-center"><PlayButton className="h-20 w-20" /></div>
        </div>
      </div>
      <p className="text-xs text-muted">
        Inner ring: 1 turn = {wheelFine} s ({Math.round(wheelFine * fps)} frames). Outer edge: 1 turn = {wheelCoarse} s.
        <span className="ml-1 font-medium text-fg">{mode === "fine" ? "Fine" : "Coarse"}</span>
      </p>
    </div>
  );
}

/* 3. Timeline: a zoomed filmstrip you drag left/right; zoom changes seconds per screen. */
export function Timeline() {
  const time = usePlayback((s) => s.time);
  const fps = useStore((s) => s.fps);
  const [zoom, setZoom] = useState(200); // px per second
  const start = useRef(0);
  const bind = useDrag(({ first, movement: [mx], event, tap }) => {
    event?.preventDefault();
    if (tap) return;
    if (first) { ctl.pause(); start.current = usePlayback.getState().time; }
    ctl.seek(start.current - mx / zoom);
  }, { pointer: { touch: true }, filterTaps: true });

  const width = 360;
  const span = width / zoom;
  const step = zoom >= 300 ? 1 / fps : zoom >= 80 ? 0.1 : 1;
  const first = Math.ceil((time - span) / step) * step;
  const marks: number[] = [];
  for (let t = first; t <= time + span && marks.length < 400; t += step) marks.push(t);
  const labelEvery = zoom >= 300 ? 0.5 : zoom >= 80 ? 1 : 5;

  return (
    <div className="flex flex-col gap-3">
      <div {...bind()} style={{ touchAction: "none" }}
        className="no-select relative h-28 cursor-ew-resize overflow-hidden rounded-2xl bg-surface-2">
        <div className="absolute inset-y-0 left-1/2">
          {marks.map((t) => {
            const x = (t - time) * zoom;
            const major = Math.abs(t / labelEvery - Math.round(t / labelEvery)) < 1e-4;
            return (
              <div key={t.toFixed(4)} className="absolute top-0" style={{ transform: `translateX(${x}px)` }}>
                <div className={clsx("w-px bg-fg", major ? "h-10 opacity-80" : "h-5 opacity-30")} />
                {major && t >= 0 && <div className="mt-1 -translate-x-1/2 font-mono text-[10px] text-muted tnum">{fmt(t, fps)}</div>}
              </div>
            );
          })}
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-accent" />
        <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-md bg-accent px-2 py-0.5 font-mono text-xs text-accent-fg tnum">
          {fmt(time, fps)}
        </div>
      </div>
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
        <PlayButton className="h-16 w-16" />
        <div className="flex flex-col gap-1">
          <input id="zoom" type="range" min={20} max={600} value={zoom} onChange={(e) => setZoom(+e.target.value)}
            className="w-full accent-[var(--accent)]" aria-label="Zoom" />
          <span className="text-xs text-muted">Zoom: {(width / zoom).toFixed(1)} s across. Drag the strip to scrub.</span>
        </div>
        <div className="flex gap-1">
          <button className={clsx(big, "h-14 w-12")} onClick={() => ctl.frame(-1)} aria-label="1 frame back"><StepBack size={20} /></button>
          <button className={clsx(big, "h-14 w-12")} onClick={() => ctl.frame(1)} aria-label="1 frame on"><StepForward size={20} /></button>
        </div>
      </div>
    </div>
  );
}

/* 4. Swipe pad: tap = play/pause, slide sideways = scrub (slow near the start, faster the further you go). */
export function SwipePad() {
  const start = useRef(0);
  const [hint, setHint] = useState<string | null>(null);
  const fps = useStore((s) => s.fps);
  const playing = usePlayback((s) => s.playing);
  const bind = useDrag(({ first, last, movement: [mx], tap, event }) => {
    event?.preventDefault();
    if (tap) { ctl.toggle(); return; }
    if (first) { ctl.pause(); start.current = usePlayback.getState().time; }
    // accelerating curve: 100 px ~ 0.33 s, 300 px ~ 3 s
    const dt = Math.sign(mx) * (Math.abs(mx) / 100) ** 2 / 3;
    ctl.seek(start.current + dt);
    setHint(last ? null : `${dt >= 0 ? "+" : ""}${dt.toFixed(2)} s · ${Math.round(dt * fps)} frames`);
  }, { pointer: { touch: true }, filterTaps: true });
  return (
    <div {...bind()} style={{ touchAction: "none" }}
      className="no-select flex h-56 cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-line bg-surface-2 text-center">
      {hint ? (
        <span className="font-mono text-3xl font-bold text-accent tnum">{hint}</span>
      ) : (
        <>
          {playing ? <Pause size={36} /> : <Play size={36} />}
          <span className="text-sm text-muted">Tap to {playing ? "pause" : "play"}. Slide left or right to scrub.</span>
          <span className="text-xs text-muted">Small slides move a few frames, long slides move seconds.</span>
        </>
      )}
    </div>
  );
}
