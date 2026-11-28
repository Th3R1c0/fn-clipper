import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Segment = { id: string; videoId: string; label: string; start: number; end: number; createdAt: number };
export type ViewerPrefs = { tab: Status | "all"; move: string | null; mode: "once" | "loop" | "all" };
export type Status = "later" | "new" | "dev" | "done";
export type Video = { id: string; title: string; addedAt: number; kind?: "youtube" | "file"; status?: Status; duration?: number };
export const STATUSES: { id: Status; name: string }[] = [
  { id: "later", name: "To do" },
  { id: "new", name: "New" },
  { id: "dev", name: "In dev" },
  { id: "done", name: "Done" },
];
/** Older saves have no status: treat a video with labels as in dev, otherwise new. */
export const statusOf = (v: Video, clips: number): Status => v.status ?? (clips ? "dev" : "new");
export type ControlStyle = "buttons" | "wheel" | "timeline" | "swipe";
export type SpeedStyle = "chips" | "dial" | "slider";
export type Pending = { videoId: string; label: string | null; start: number };
export type Settings = {
  defaultRate: number;      // speed each video starts at
  volume: number;           // 0-100
  muted: boolean;
  smallJump: number;        // seconds, Buttons view
  bigJump: number;          // seconds, Buttons view
  wheelFine: number;        // seconds per turn, inner ring
  wheelCoarse: number;      // seconds per turn, outer edge
  pauseOnStart: boolean;    // pause when you press Start a move
  playAfterPick: boolean;   // resume playing once the move is picked
  rememberPosition: boolean;
};
export const DEFAULT_SETTINGS: Settings = {
  defaultRate: 1, volume: 60, muted: false, smallJump: 1, bigJump: 5, wheelFine: 1, wheelCoarse: 10,
  pauseOnStart: true, playAfterPick: false, rememberPosition: true,
};

type State = {
  videos: Video[];
  segments: Segment[];
  moves: string[];
  currentVideo: string | null;
  controlStyle: ControlStyle;
  speedStyle: SpeedStyle;
  fps: 30 | 60;
  pending: Pending | null;
  showPickers: boolean;
  settings: Settings;
  positions: Record<string, number>;
  setShowPickers: (v: boolean) => void;
  setSettings: (patch: Partial<Settings>) => void;
  resetSettings: () => void;
  savePosition: (videoId: string, t: number) => void;
  addVideo: (id: string, kind?: "youtube" | "file", opts?: { status?: Status; open?: boolean }) => void;
  setStatus: (id: string, status: Status) => void;
  setDuration: (id: string, duration: number) => void;
  viewer: ViewerPrefs;
  setViewer: (patch: Partial<ViewerPrefs>) => void;
  setTitle: (id: string, title: string) => void;
  removeVideo: (id: string) => void;
  setCurrent: (id: string | null) => void;
  setControlStyle: (s: ControlStyle) => void;
  setSpeedStyle: (s: SpeedStyle) => void;
  setFps: (f: 30 | 60) => void;
  addMove: (name: string) => void;
  removeMove: (name: string) => void;
  startMark: (videoId: string, start: number) => void;
  setPendingLabel: (label: string) => void;
  cancelMark: () => void;
  finishMark: (end: number) => Segment | null;
  updateSegment: (id: string, patch: Partial<Segment>) => void;
  deleteSegment: (id: string) => void;
  importData: (data: { videos?: Video[]; segments?: Segment[]; moves?: string[] }) => void;
};

const safeStorage = {
  getItem: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage full or blocked */ } },
  removeItem: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const uid = () => Math.random().toString(36).slice(2, 10);

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      videos: [],
      segments: [],
      moves: ["Peanut butter edit", "Quad edit", "Side jump", "Triple edit"],
      currentVideo: null,
      controlStyle: "buttons",
      speedStyle: "chips",
      fps: 30,
      pending: null,
      showPickers: true,
      settings: DEFAULT_SETTINGS,
      positions: {},
      setShowPickers: (showPickers) => set({ showPickers }),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      resetSettings: () => set({ settings: DEFAULT_SETTINGS }),
      savePosition: (videoId, t) => set((s) => ({ positions: { ...s.positions, [videoId]: t } })),
      addVideo: (id, kind = "youtube", opts = {}) =>
        set((s) => ({
          videos: s.videos.some((v) => v.id === id)
            ? s.videos
            : [{ id, title: id, addedAt: Date.now(), kind, status: opts.status ?? "new" }, ...s.videos],
          currentVideo: opts.open === false ? s.currentVideo : id,
        })),
      setDuration: (id, duration) =>
        set((s) => ({ videos: s.videos.map((v) => (v.id === id && v.duration !== duration ? { ...v, duration } : v)) })),
      viewer: { tab: "all", move: null, mode: "once" },
      setViewer: (patch) => set((s) => ({ viewer: { ...s.viewer, ...patch } })),
      setStatus: (id, status) => set((s) => ({ videos: s.videos.map((v) => (v.id === id ? { ...v, status } : v)) })),
      setTitle: (id, title) => set((s) => ({ videos: s.videos.map((v) => (v.id === id ? { ...v, title } : v)) })),
      removeVideo: (id) =>
        set((s) => ({
          videos: s.videos.filter((v) => v.id !== id),
          segments: s.segments.filter((x) => x.videoId !== id),
          currentVideo: s.currentVideo === id ? null : s.currentVideo,
        })),
      setCurrent: (id) => set({ currentVideo: id }),
      setControlStyle: (controlStyle) => set({ controlStyle }),
      setSpeedStyle: (speedStyle) => set({ speedStyle }),
      setFps: (fps) => set({ fps }),
      addMove: (name) => {
        const n = name.trim();
        if (n && !get().moves.includes(n)) set((s) => ({ moves: [...s.moves, n] }));
      },
      removeMove: (name) => set((s) => ({ moves: s.moves.filter((m) => m !== name) })),
      startMark: (videoId, start) => set({ pending: { videoId, label: null, start } }),
      setPendingLabel: (label) => set((s) => (s.pending ? { pending: { ...s.pending, label } } : {})),
      cancelMark: () => set({ pending: null }),
      finishMark: (end) => {
        const p = get().pending;
        if (!p || !p.label) return null;
        const [a, b] = end >= p.start ? [p.start, end] : [end, p.start];
        const seg: Segment = { id: uid(), videoId: p.videoId, label: p.label, start: a, end: b, createdAt: Date.now() };
        set((s) => ({
          segments: [...s.segments, seg],
          pending: null,
          // first label on a new or to-do video moves it to in dev
          videos: s.videos.map((v) => (v.id === p.videoId && (v.status ?? "new") !== "done" && v.status !== "dev" ? { ...v, status: "dev" } : v)),
        }));
        return seg;
      },
      updateSegment: (id, patch) =>
        set((s) => ({ segments: s.segments.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteSegment: (id) => set((s) => ({ segments: s.segments.filter((x) => x.id !== id) })),
      importData: (data) =>
        set((s) => {
          const vids = new Map(s.videos.map((v) => [v.id, v]));
          (data.videos ?? []).forEach((v) => vids.set(v.id, vids.get(v.id) ?? v));
          const segs = new Map(s.segments.map((x) => [x.id, x]));
          (data.segments ?? []).forEach((x) => segs.set(x.id, x));
          return {
            videos: [...vids.values()],
            segments: [...segs.values()],
            moves: [...new Set([...s.moves, ...(data.moves ?? []), ...(data.segments ?? []).map((x) => x.label)])],
          };
        }),
    }),
    {
      name: "move-labeller-v1",
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>;
        return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) }, viewer: { ...current.viewer, ...(p.viewer ?? {}) } };
      },
      storage: createJSONStorage(() => safeStorage), partialize: ({ pending: _p, ...rest }) => rest },
  ),
);

export function parseYouTube(input: string): { id: string; t: number } | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return { id: s, t: 0 };
  try {
    const u = new URL(s.startsWith("http") ? s : `https://${s}`);
    let id: string | null = null;
    if (u.hostname.endsWith("youtu.be")) id = u.pathname.slice(1, 12);
    else if (u.searchParams.get("v")) id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/\/(shorts|embed|live|v)\/([\w-]{11})/);
      if (m) id = m[2];
    }
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    const tRaw = u.searchParams.get("t") ?? u.searchParams.get("start") ?? "0";
    const tm = tRaw.match(/(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?/);
    const t = tm ? (+(tm[1] ?? 0)) * 3600 + (+(tm[2] ?? 0)) * 60 + (+(tm[3] ?? 0)) : 0;
    return { id, t };
  } catch {
    return null;
  }
}

export function fmt(t: number, fps = 30) {
  const sign = t < 0 ? "-" : "";
  const frames = Math.round(Math.abs(t) * fps);
  const secs = Math.floor(frames / fps);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  const f = frames % fps;
  return `${sign}${m}:${String(s).padStart(2, "0")}.${String(f).padStart(2, "0")}`;
}

export function toCsv(segments: Segment[]) {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = [...segments]
    .sort((a, b) => a.videoId.localeCompare(b.videoId) || a.start - b.start)
    .map((x) => [x.videoId, x.start.toFixed(3), x.end.toFixed(3), esc(x.label)].join(","));
  return ["video,start,end,label", ...rows].join("\n");
}
