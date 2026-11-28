import { useEffect, useRef } from "react";
import YouTube, { type YouTubeEvent, type YouTubePlayer } from "react-youtube";
import { create } from "zustand";
import { useStore } from "./store";

type Playback = {
  time: number;
  duration: number;
  playing: boolean;
  rate: number;
  rates: number[];
  ready: boolean;
};

export const isPendingSeek = () => pendingSeek !== null;

export const usePlayback = create<Playback>(() => ({
  time: 0,
  duration: 0,
  playing: false,
  rate: 1,
  rates: [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
  ready: false,
}));

/** A playback backend: the YouTube iframe or a local <video>. */
export type Driver = {
  play: () => void;
  pause: () => void;
  seekTo: (t: number) => void;
  setPlaybackRate: (r: number) => void;
  setVolume: (volume: number, muted: boolean) => void;
};
let player: YouTubePlayer | null = null;
let driver: Driver | null = null;
export const setDriver = (d: Driver | null) => { driver = d; };
let lastSeek = 0;
let pendingSeek: number | null = null;

const clamp = (t: number) => Math.max(0, Math.min(t, usePlayback.getState().duration || t));

/** Imperative controls shared by every control style. */
export const ctl = {
  play: () => driver?.play(),
  pause: () => driver?.pause(),
  toggle: () => (usePlayback.getState().playing ? ctl.pause() : ctl.play()),
  /** Seek, throttled so drag gestures don't flood the iframe. */
  seek: (t: number) => {
    t = clamp(t);
    usePlayback.setState({ time: t });
    const now = performance.now();
    if (now - lastSeek > 50) {
      lastSeek = now;
      pendingSeek = null;
      driver?.seekTo(t);
    } else {
      pendingSeek = t;
      setTimeout(() => {
        if (pendingSeek !== null) {
          driver?.seekTo(pendingSeek);
          pendingSeek = null;
          lastSeek = performance.now();
        }
      }, 60);
    }
  },
  nudge: (dt: number) => ctl.seek(usePlayback.getState().time + dt),
  frame: (n: number) => {
    ctl.pause();
    ctl.nudge(n / useStore.getState().fps);
  },
  setRate: (r: number) => {
    const { rates } = usePlayback.getState();
    const nearest = rates.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a), rates[0]);
    driver?.setPlaybackRate(nearest);
    usePlayback.setState({ rate: nearest });
  },
  now: () => usePlayback.getState().time,
  applyVolume: () => {
    const { volume, muted } = useStore.getState().settings;
    driver?.setVolume(volume, muted);
  },
};

/** Captions are never wanted here: switch them off, and again whenever YouTube reloads them. */
function hideCaptions(p: YouTubePlayer) {
  try { p.unloadModule("captions"); } catch { /* not loaded */ }
  try { p.unloadModule("cc"); } catch { /* not loaded */ }
  try { p.setOption("captions", "track", {}); } catch { /* not supported */ }
}

export function Player({ videoId, startAt }: { videoId: string; startAt: number }) {
  const raf = useRef(0);
  // a link's own ?t= wins; otherwise pick up where you left off
  const resumeAt = useRef(startAt || (useStore.getState().settings.rememberPosition ? useStore.getState().positions[videoId] ?? 0 : 0));
  const setTitle = useStore((s) => s.setTitle);

  useEffect(() => {
    const tick = async () => {
      if (player && usePlayback.getState().playing && pendingSeek === null) {
        const t = await player.getCurrentTime();
        if (typeof t === "number") usePlayback.setState({ time: t });
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, []);

  useEffect(() => () => { player = null; setDriver(null); usePlayback.setState({ ready: false, playing: false, time: 0 }); }, [videoId]);

  const onReady = async (e: YouTubeEvent) => {
    player = e.target;
    const p = player;
    setDriver({
      play: () => p.playVideo(), pause: () => p.pauseVideo(), seekTo: (t) => p.seekTo(t, true),
      setPlaybackRate: (r) => p.setPlaybackRate(r),
      setVolume: (v, m) => { p.setVolume(v); if (m) p.mute(); else p.unMute(); },
    });
    hideCaptions(p);
    ctl.applyVolume();
    ctl.setRate(useStore.getState().settings.defaultRate);
    const startAt = resumeAt.current;
    const [duration, rates, data] = await Promise.all([
      player.getDuration(), player.getAvailablePlaybackRates(), player.getVideoData(),
    ]);
    usePlayback.setState({ ready: true, duration, rates: rates?.length ? rates : usePlayback.getState().rates, time: startAt });
    if (data?.title) setTitle(videoId, data.title);
    if (duration) useStore.getState().setDuration(videoId, duration);
    if (startAt) player.seekTo(startAt, true);
    player.pauseVideo();
  };

  const onStateChange = async (e: YouTubeEvent<number>) => {
    // 1 playing, 2 paused, 0 ended, 3 buffering
    if (e.data === 1 || e.data === 3 || e.data === -1) hideCaptions(e.target);
    if (e.data === 1) usePlayback.setState({ playing: true });
    if (e.data === 2 || e.data === 0) {
      usePlayback.setState({ playing: false });
      const t = await e.target.getCurrentTime();
      if (pendingSeek === null) usePlayback.setState({ time: t });
    }
    const d = await e.target.getDuration();
    if (d) usePlayback.setState({ duration: d });
  };

  return (
    <div className="relative w-full overflow-hidden bg-black" style={{ aspectRatio: "16 / 9" }}>
      <YouTube
        key={videoId}
        videoId={videoId}
        className="absolute inset-0"
        iframeClassName="w-full h-full"
        opts={{
          playerVars: {
            controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1,
            fs: 0, iv_load_policy: 3, cc_load_policy: 0, start: Math.floor(resumeAt.current),
          },
        }}
        onReady={onReady}
        onStateChange={onStateChange}
        onPlaybackRateChange={(e: YouTubeEvent<number>) => usePlayback.setState({ rate: e.data })}
      />
      {/* Covers YouTube's own UI: a tap toggles play instead */}
      <button
        aria-label="Play or pause"
        className="absolute inset-0 h-full w-full cursor-pointer bg-transparent"
        onClick={() => ctl.toggle()}
      />
    </div>
  );
}
