import { useEffect, useMemo, useRef, useState } from "react";
import { Drawer } from "vaul";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { AnimatePresence, motion } from "motion/react";
import { Toaster, toast } from "sonner";
import clsx from "clsx";
import { Download, Eye, EyeOff, Film, Flag, Link2, ListVideo, Play, Plus, Square, Trash2, X } from "lucide-react";
import { SettingsDrawer } from "./settings";
import { Player, ctl, usePlayback } from "./player";
import { FilePlayer, OpenFileButton } from "./fileplayer";
import { ButtonsPad, JogWheel, SwipePad, Timeline } from "./controls";
import { SpeedChips, SpeedDial, SpeedSlider } from "./speed";
import { fmt, parseYouTube, toCsv, useStore, type ControlStyle, type Segment, type SpeedStyle } from "./store";

const CONTROL_STYLES: { id: ControlStyle; name: string }[] = [
  { id: "buttons", name: "Buttons" },
  { id: "wheel", name: "Wheel" },
  { id: "timeline", name: "Timeline" },
  { id: "swipe", name: "Swipe" },
];
const SPEED_STYLES: { id: SpeedStyle; name: string }[] = [
  { id: "chips", name: "Chips" },
  { id: "dial", name: "Dial" },
  { id: "slider", name: "Slider" },
];

/* colour per move, stable by name, from a small fixed set that reads on both themes */
const HUES = [212, 28, 152, 280, 346, 48, 188, 100];
export const moveColor = (name: string, moves: string[]) => {
  const i = Math.max(0, moves.indexOf(name));
  return `hsl(${HUES[i % HUES.length]} 80% 55%)`;
};

function Segmented<T extends string>({ value, onChange, items, label }: {
  value: T; onChange: (v: T) => void; items: { id: T; name: string }[]; label: string;
}) {
  return (
    <ToggleGroup.Root type="single" value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label}
      className="grid rounded-xl bg-surface-2 p-1" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((it) => (
        <ToggleGroup.Item key={it.id} value={it.id}
          className="relative h-10 rounded-lg text-sm font-semibold text-muted data-[state=on]:text-fg">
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

function LinkInput({ autoFocus }: { autoFocus?: boolean }) {
  const addVideo = useStore((s) => s.addVideo);
  const [val, setVal] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseYouTube(val);
    if (!p) { toast.error("That doesn't look like a YouTube link. Paste the full link from Share > Copy link."); return; }
    addVideo(p.id);
    startAt.current = p.t;
    setVal("");
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <label htmlFor="yt-link" className="sr-only">YouTube link</label>
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface-2 px-3 focus-within:ring-2 focus-within:ring-accent">
        <Link2 size={18} className="shrink-0 text-muted" />
        <input id="yt-link" value={val} onChange={(e) => setVal(e.target.value)} autoFocus={autoFocus}
          placeholder="Paste a YouTube link" inputMode="url" autoComplete="off"
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none focus-visible:outline-none placeholder:text-muted" />
      </div>
      <button className="h-12 rounded-xl bg-accent px-4 font-semibold text-accent-fg active:scale-95">Load</button>
    </form>
  );
}

function SourcePicker({ autoFocus }: { autoFocus?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <LinkInput autoFocus={autoFocus} />
      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> or a clip saved on this device <span className="h-px flex-1 bg-line" />
      </div>
      <OpenFileButton label="Open a video file" className="h-12 rounded-xl bg-surface-2 font-semibold active:scale-95" />
    </div>
  );
}
const startAt = { current: 0 };

function ProgressBar({ segments, moves }: { segments: Segment[]; moves: string[] }) {
  const { time, duration } = usePlayback();
  const pending = useStore((s) => s.pending);
  const ref = useRef<HTMLDivElement>(null);
  const seekAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    ctl.seek(((clientX - r.left) / r.width) * duration);
  };
  const pct = (t: number) => `${duration ? (t / duration) * 100 : 0}%`;
  return (
    <div ref={ref} className="no-select relative h-7 cursor-pointer touch-none"
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); seekAt(e.clientX); }}
      onPointerMove={(e) => e.buttons && seekAt(e.clientX)}>
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-surface-2" />
      <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-fg/40" style={{ width: pct(time) }} />
      {segments.map((s) => (
        <div key={s.id} className="absolute top-1/2 h-3 -translate-y-1/2 rounded-sm"
          style={{ left: pct(s.start), width: `max(3px, ${pct(s.end - s.start)})`, background: moveColor(s.label, moves) }} />
      ))}
      {pending && (
        <div className="absolute top-1/2 h-3 -translate-y-1/2 animate-pulse rounded-sm bg-rec"
          style={{ left: pct(Math.min(pending.start, time)), width: `max(3px, ${pct(Math.abs(time - pending.start))})` }} />
      )}
      <div className="absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" style={{ left: pct(time) }} />
    </div>
  );
}

function MarkButton({ onPick }: { onPick: () => void }) {
  const pending = useStore((s) => s.pending);
  const current = useStore((s) => s.currentVideo);
  const fps = useStore((s) => s.fps);
  const time = usePlayback((s) => s.time);
  const { startMark, finishMark, cancelMark, deleteSegment } = useStore.getState();

  if (pending?.label) {
    const dur = time - pending.start;
    return (
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <button onClick={() => {
          ctl.pause();
          const seg = finishMark(ctl.now());
          if (seg) toast.success(`Saved ${seg.label}, ${fmt(seg.start, fps)} to ${fmt(seg.end, fps)}`, {
            action: { label: "Undo", onClick: () => deleteSegment(seg.id) },
          });
        }}
          className="flex h-16 items-center justify-center gap-3 rounded-2xl bg-rec text-lg font-bold text-rec-fg active:scale-[0.98]">
          <Square size={20} fill="currentColor" />
          <span className="truncate">End {pending.label}</span>
          <span className="font-mono text-sm opacity-90 tnum">{dur >= 0 ? "+" : ""}{dur.toFixed(2)}s</span>
        </button>
        <button onClick={cancelMark} aria-label="Cancel this mark" className="h-16 w-16 rounded-2xl bg-surface-2 text-muted active:scale-95">
          <X className="mx-auto" />
        </button>
      </div>
    );
  }
  return (
    <button disabled={!current} onClick={() => { if (useStore.getState().settings.pauseOnStart) ctl.pause(); startMark(current!, ctl.now()); onPick(); }}
      className="flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-fg text-lg font-bold text-bg active:scale-[0.98] disabled:opacity-40">
      <Flag size={20} /> Start a move here
      <span className="font-mono text-sm opacity-70 tnum">{fmt(time, fps)}</span>
    </button>
  );
}

function MovePicker({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { moves, pending, fps, addMove, setPendingLabel, cancelMark, removeMove } = useStore();
  const [newMove, setNewMove] = useState("");
  const [editing, setEditing] = useState(false);
  const pick = (m: string) => {
    setPendingLabel(m);
    if (useStore.getState().settings.playAfterPick) setTimeout(ctl.play, 250);
    onOpenChange(false);
    toast(`${m} started at ${fmt(pending?.start ?? 0, fps)}`, { description: "Press play, then End when it finishes." });
  };
  return (
    <Drawer.Root open={open} onOpenChange={(o) => { if (!o && !useStore.getState().pending?.label) cancelMark(); onOpenChange(o); }}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85vh] max-w-xl flex-col rounded-t-3xl bg-surface pb-[max(16px,env(safe-area-inset-bottom))] outline-none">
          <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-line" />
          <div className="flex items-baseline justify-between px-5 pt-4">
            <Drawer.Title className="text-xl font-bold">What move is it?</Drawer.Title>
            <span className="font-mono text-sm text-muted tnum">starts {fmt(pending?.start ?? 0, fps)}</span>
          </div>
          <Drawer.Description className="px-5 pt-1 text-sm text-muted">Pick one. Then press play and press End when the move finishes.</Drawer.Description>
          <div className="grid grid-cols-2 gap-2 overflow-y-auto px-5 py-4">
            {moves.map((m) => (
              <div key={m} className="relative">
                <button onClick={() => (editing ? null : pick(m))}
                  className="flex h-16 w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 text-left font-semibold active:scale-95">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: moveColor(m, moves) }} />
                  <span className="min-w-0 leading-tight">{m}</span>
                </button>
                {editing && (
                  <button onClick={() => removeMove(m)} aria-label={`Remove ${m}`}
                    className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-rec text-rec-fg">
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <form className="flex gap-2 px-5" onSubmit={(e) => { e.preventDefault(); if (newMove.trim()) { addMove(newMove); setNewMove(""); } }}>
            <label htmlFor="new-move" className="sr-only">New move name</label>
            <input id="new-move" value={newMove} onChange={(e) => setNewMove(e.target.value)} placeholder="Add a move, e.g. Pancake edit"
              className="h-12 min-w-0 flex-1 rounded-xl bg-surface-2 px-3 text-base outline-none placeholder:text-muted" />
            <button className="h-12 w-12 rounded-xl bg-surface-2" aria-label="Add move"><Plus className="mx-auto" /></button>
            <button type="button" onClick={() => setEditing((e) => !e)} className="h-12 rounded-xl px-3 text-sm font-semibold text-muted">
              {editing ? "Done" : "Edit"}
            </button>
          </form>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function SegmentRow({ s, moves }: { s: Segment; moves: string[] }) {
  const fps = useStore((st) => st.fps);
  const { updateSegment, deleteSegment } = useStore.getState();
  const [open, setOpen] = useState(false);
  const f = 1 / fps;
  const Nudge = ({ field }: { field: "start" | "end" }) => (
    <div className="flex items-center gap-1">
      <span className="w-10 text-xs text-muted">{field === "start" ? "Start" : "End"}</span>
      <button className="h-10 w-12 rounded-lg bg-surface-2 text-sm font-semibold" onClick={() => { updateSegment(s.id, { [field]: s[field] - f }); ctl.seek(s[field] - f); }}>−1f</button>
      <button className="h-10 flex-1 rounded-lg bg-surface-2 font-mono text-sm tnum" onClick={() => ctl.seek(s[field])}>{fmt(s[field], fps)}</button>
      <button className="h-10 w-12 rounded-lg bg-surface-2 text-sm font-semibold" onClick={() => { updateSegment(s.id, { [field]: s[field] + f }); ctl.seek(s[field] + f); }}>+1f</button>
      <button className="h-10 rounded-lg bg-surface-2 px-2 text-xs font-semibold" onClick={() => updateSegment(s.id, { [field]: ctl.now() })}>Set to now</button>
    </div>
  );
  return (
    <li className="rounded-2xl bg-surface">
      <div className="flex items-center gap-3 p-3">
        <button onClick={() => { ctl.seek(Math.max(0, s.start - 0.5)); ctl.play(); }} aria-label="Play this move"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-2"><Play size={18} /></button>
        <button className="min-w-0 flex-1 text-left" onClick={() => setOpen((o) => !o)}>
          <div className="flex items-center gap-2 font-semibold">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: moveColor(s.label, moves) }} />
            <span className="truncate">{s.label}</span>
          </div>
          <div className="font-mono text-xs text-muted tnum">{fmt(s.start, fps)} → {fmt(s.end, fps)} · {(s.end - s.start).toFixed(2)}s</div>
        </button>
        <button onClick={() => setOpen((o) => !o)} className="h-11 rounded-xl px-3 text-sm font-semibold text-muted">{open ? "Done" : "Adjust"}</button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="flex flex-col gap-2 border-t border-line p-3">
              <Nudge field="start" />
              <Nudge field="end" />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {moves.map((m) => (
                  <button key={m} onClick={() => updateSegment(s.id, { label: m })}
                    className={clsx("h-9 rounded-lg px-3 text-xs font-semibold", m === s.label ? "bg-accent text-accent-fg" : "bg-surface-2")}>{m}</button>
                ))}
              </div>
              <button onClick={() => deleteSegment(s.id)} className="flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-rec">
                <Trash2 size={16} /> Delete
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function LibraryDrawer() {
  const { videos, segments, currentVideo, setCurrent, removeVideo, moves, importData } = useStore();
  const [confirm, setConfirm] = useState<string | null>(null);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    segments.forEach((s) => (c[s.videoId] = (c[s.videoId] ?? 0) + 1));
    return c;
  }, [segments]);
  const csv = toCsv(segments);
  const stamp = new Date().toISOString().slice(0, 10);
  const ids = videos.filter((v) => v.kind !== "file").map((v) => v.id).join(" ");
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <Drawer.Root>
      <Drawer.Trigger className="flex h-11 items-center gap-2 rounded-xl bg-surface-2 px-3 text-sm font-semibold">
        <ListVideo size={18} /> {segments.length}
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90vh] max-w-xl flex-col rounded-t-3xl bg-surface pb-[max(16px,env(safe-area-inset-bottom))] outline-none">
          <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-line" />
          <div className="flex flex-col gap-4 overflow-y-auto px-5 pt-4">
            <Drawer.Title className="text-xl font-bold">Videos and export</Drawer.Title>
            <Drawer.Description className="sr-only">Switch video, export labels, back up or restore.</Drawer.Description>
            <SourcePicker />
            <ul className="flex flex-col gap-2">
              {videos.length === 0 && <li className="text-sm text-muted">No videos yet. Paste a link above.</li>}
              {videos.map((v) => (
                <li key={v.id} className={clsx("flex items-center gap-3 rounded-2xl p-2", v.id === currentVideo ? "bg-accent/15" : "bg-surface-2")}>
                  {v.kind === "file" ? (
                    <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg bg-surface text-muted"><Film size={18} /></div>
                  ) : (
                    <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" />
                  )}
                  <Drawer.Close asChild>
                    <button className="min-w-0 flex-1 text-left" onClick={() => setCurrent(v.id)}>
                      <div className="truncate text-sm font-semibold">{v.title}</div>
                      <div className="text-xs text-muted">{counts[v.id] ?? 0} moves labelled</div>
                    </button>
                  </Drawer.Close>
                  {confirm === v.id ? (
                    <button onClick={() => { removeVideo(v.id); setConfirm(null); }} className="h-10 rounded-lg bg-rec px-3 text-xs font-bold text-rec-fg">Delete all</button>
                  ) : (
                    <button onClick={() => setConfirm(v.id)} aria-label="Remove video" className="h-10 w-10 text-muted"><Trash2 size={18} className="mx-auto" /></button>
                  )}
                </li>
              ))}
            </ul>

            <section className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-4">
              <h3 className="font-bold">Export for edit-spotter</h3>
              <p className="text-sm text-muted">{segments.length} moves across {videos.length} videos. The CSV has columns video, start, end, label, with times in seconds.</p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => download(`moves-${stamp}.csv`, csv, "text/csv")} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-accent font-semibold text-accent-fg">
                  <Download size={18} /> CSV
                </button>
                <button onClick={() => download(`move-labeller-backup-${stamp}.json`, JSON.stringify({ videos, segments, moves }, null, 1), "application/json")}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl bg-surface font-semibold">
                  <Download size={18} /> Backup
                </button>
              </div>
              <button onClick={() => fileRef.current?.click()} className="h-11 rounded-xl text-sm font-semibold text-muted">Restore from a backup file</button>
              <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) return;
                try { importData(JSON.parse(await f.text())); toast.success("Backup restored"); } catch { toast.error("That file isn't a Move Labeller backup."); }
              }} />
              {ids && (
                <>
                  <p className="pt-2 text-sm text-muted">To train on these, download the videos to your Mac named by their ID so they match the CSV:</p>
                  <code className="block overflow-x-auto whitespace-pre rounded-lg bg-surface p-3 font-mono text-xs">{`yt-dlp -f "bv*[height<=1080]" -o "%(id)s.%(ext)s" ${ids}`}</code>
                </>
              )}
            </section>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function useKeys(onPick: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " ") { e.preventDefault(); ctl.toggle(); }
      else if (e.key === "ArrowLeft") ctl.frame(e.shiftKey ? -10 : -1);
      else if (e.key === "ArrowRight") ctl.frame(e.shiftKey ? 10 : 1);
      else if (e.key.toLowerCase() === "m") {
        const st = useStore.getState();
        if (st.pending?.label) { ctl.pause(); st.finishMark(ctl.now()); toast.success("Saved"); }
        else if (st.currentVideo && !st.pending) { if (st.settings.pauseOnStart) ctl.pause(); st.startMark(st.currentVideo, ctl.now()); onPick(); }
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onPick]);
}

/** Remember where each video was, about once a second, so it reopens there. */
function useSavePosition() {
  useEffect(() => {
    let last = -10;
    return usePlayback.subscribe(({ time, ready }) => {
      const id = useStore.getState().currentVideo;
      if (!id || !ready || Math.abs(time - last) < 1) return;
      last = time;
      useStore.getState().savePosition(id, time);
    });
  }, []);
}

export default function App() {
  const { currentVideo, videos, segments, moves, controlStyle, speedStyle, fps, setControlStyle, setSpeedStyle, showPickers, setShowPickers } = useStore();
  useSavePosition();
  const [picker, setPicker] = useState(false);
  const { time, rate } = usePlayback();
  useKeys(() => setPicker(true));
  const video = videos.find((v) => v.id === currentVideo);
  const segs = useMemo(() => segments.filter((s) => s.videoId === currentVideo).sort((a, b) => a.start - b.start), [segments, currentVideo]);

  return (
    <div className="mx-auto flex min-h-full max-w-xl flex-col gap-3 pb-28"
      style={{ paddingLeft: "max(12px, env(safe-area-inset-left, 0px))", paddingRight: "max(12px, env(safe-area-inset-right, 0px))", paddingTop: "max(10px, env(safe-area-inset-top, 0px))" }}>
      <Toaster position="top-center" richColors closeButton />
      <header className="flex items-center gap-2">
        <Film size={20} className="text-accent" />
        <h1 className="min-w-0 flex-1 truncate text-base font-bold">{video ? video.title : "Move Labeller"}</h1>
        <button onClick={() => setShowPickers(!showPickers)} aria-label={showPickers ? "Hide style tabs" : "Show style tabs"}
          aria-pressed={!showPickers} className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2">
          {showPickers ? <Eye size={19} /> : <EyeOff size={19} />}
        </button>
        <SettingsDrawer />
        <LibraryDrawer />
      </header>

      {!currentVideo ? (
        <section className="flex flex-col gap-4 rounded-3xl bg-surface p-5">
          <h2 className="text-2xl font-bold leading-tight" style={{ textWrap: "balance" }}>Label Fortnite moves frame by frame</h2>
          <ol className="flex flex-col gap-2 text-sm text-muted">
            <li><b className="text-fg">1.</b> Paste a YouTube link to a 1v1, or open a clip from your device.</li>
            <li><b className="text-fg">2.</b> When a move begins, press <b className="text-fg">Start a move here</b> and pick what it is.</li>
            <li><b className="text-fg">3.</b> Press play, then <b className="text-fg">End</b> the moment it finishes.</li>
            <li><b className="text-fg">4.</b> Export the CSV for edit-spotter.</li>
          </ol>
          <SourcePicker autoFocus />
        </section>
      ) : (
        <>
          <div className="-mx-3 sm:mx-0 sm:overflow-hidden sm:rounded-2xl">
            {video?.kind === "file"
              ? <FilePlayer key={currentVideo} videoId={currentVideo} />
              : <Player videoId={currentVideo} startAt={startAt.current} />}
          </div>
          <div className="flex items-center justify-between font-mono text-sm tnum">
            <span className="text-lg font-bold">{fmt(time, fps)}</span>
            <span className="text-muted">{rate}× · frame {Math.round(time * fps)}</span>
          </div>
          <ProgressBar segments={segs} moves={moves} />

          <section className="flex flex-col gap-3">
            {showPickers && <Segmented label="Controls" value={controlStyle} onChange={setControlStyle} items={CONTROL_STYLES} />}
            <AnimatePresence mode="wait">
              <motion.div key={controlStyle} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
                {controlStyle === "buttons" && <ButtonsPad />}
                {controlStyle === "wheel" && <JogWheel />}
                {controlStyle === "timeline" && <Timeline />}
                {controlStyle === "swipe" && <SwipePad />}
              </motion.div>
            </AnimatePresence>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl bg-surface p-3">
            {showPickers && (
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-bold">Speed</h2>
                <div className="flex-1"><Segmented label="Speed control" value={speedStyle} onChange={setSpeedStyle} items={SPEED_STYLES} /></div>
              </div>
            )}
            {speedStyle === "chips" && <SpeedChips />}
            {speedStyle === "dial" && <SpeedDial />}
            {speedStyle === "slider" && <SpeedSlider />}
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold">Moves in this video <span className="font-normal text-muted">({segs.length})</span></h2>
            {segs.length === 0 ? (
              <p className="rounded-2xl bg-surface p-4 text-sm text-muted">Nothing labelled yet. Find the first frame of a move, then press Start a move here.</p>
            ) : (
              <ul className="flex flex-col gap-2">{segs.map((s) => <SegmentRow key={s.id} s={s} moves={moves} />)}</ul>
            )}
          </section>
        </>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/90 pt-3 backdrop-blur"
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))", paddingLeft: "max(12px, env(safe-area-inset-left, 0px))", paddingRight: "max(12px, env(safe-area-inset-right, 0px))" }}>
        <div className="mx-auto max-w-xl"><MarkButton onPick={() => setPicker(true)} /></div>
      </div>
      <MovePicker open={picker} onOpenChange={setPicker} />
    </div>
  );
}
