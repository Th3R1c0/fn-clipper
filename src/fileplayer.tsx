import { useEffect, useRef } from "react";
import { isPendingSeek, setDriver, ctl, usePlayback } from "./player";
import { useStore } from "./store";

/** Local video files: frame-accurate, any speed from 0.1x. */
export const FILE_RATES = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2];

export const fileUrls = new Map<string, string>(); // video id -> blob: URL for this session

export const stemOf = (name: string) => name.replace(/\.[^.]+$/, "");

export function FilePlayer({ videoId }: { videoId: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const url = fileUrls.get(videoId);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    setDriver({
      play: () => { v.play().catch(() => {}); },
      pause: () => v.pause(),
      seekTo: (t) => { v.currentTime = t; },
      setPlaybackRate: (r) => { v.playbackRate = r; },
      setVolume: (vol, m) => { v.volume = vol / 100; v.muted = m; },
    });
    usePlayback.setState({ rates: FILE_RATES, rate: v.playbackRate || 1 });
    ctl.applyVolume();
    let raf = 0;
    const loop = () => {
      if (!v.paused && !isPendingSeek()) usePlayback.setState({ time: v.currentTime });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); setDriver(null); usePlayback.setState({ ready: false, playing: false, time: 0 }); };
  }, [url]);

  if (!url) return <ReopenFile videoId={videoId} />;

  return (
    <div className="relative w-full overflow-hidden bg-black" style={{ aspectRatio: "16 / 9" }}>
      <video
        ref={ref}
        src={url}
        playsInline
        preload="auto"
        className="absolute inset-0 h-full w-full object-contain"
        onLoadedMetadata={(e) => {
          const st = useStore.getState();
          const resume = st.settings.rememberPosition ? st.positions[videoId] ?? 0 : 0;
          usePlayback.setState({ duration: e.currentTarget.duration, ready: true, time: resume });
          st.setDuration(videoId, e.currentTarget.duration);
          e.currentTarget.currentTime = resume;
          ctl.setRate(st.settings.defaultRate);
          ctl.applyVolume();
        }}
        onPlay={() => usePlayback.setState({ playing: true })}
        onPause={(e) => usePlayback.setState({ playing: false, time: e.currentTarget.currentTime })}
        onSeeked={(e) => { if (!isPendingSeek()) usePlayback.setState({ time: e.currentTarget.currentTime }); }}
        onRateChange={(e) => usePlayback.setState({ rate: e.currentTarget.playbackRate })}
      />
      <button aria-label="Play or pause" className="absolute inset-0 h-full w-full cursor-pointer bg-transparent" onClick={() => ctl.toggle()} />
    </div>
  );
}

function ReopenFile({ videoId }: { videoId: string }) {
  const title = useStore((s) => s.videos.find((v) => v.id === videoId)?.title ?? videoId);
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-surface p-6 text-center" style={{ aspectRatio: "16 / 9" }}>
      <p className="text-sm text-muted">Your labels for <b className="text-fg">{title}</b> are saved. Open the same video file to keep going.</p>
      <OpenFileButton label="Open the video file" />
    </div>
  );
}

export function OpenFileButton({ label = "Open a video", className }: { label?: string; className?: string }) {
  const addVideo = useStore((s) => s.addVideo);
  const setTitle = useStore((s) => s.setTitle);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button onClick={() => input.current?.click()}
        className={className ?? "h-12 rounded-xl bg-accent px-5 font-semibold text-accent-fg active:scale-95"}>{label}</button>
      <input ref={input} type="file" accept="video/*" className="hidden" onChange={(e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const id = stemOf(f.name);
        const old = fileUrls.get(id);
        if (old) URL.revokeObjectURL(old);
        fileUrls.set(id, URL.createObjectURL(f));
        addVideo(id, "file");
        setTitle(id, f.name);
        e.target.value = "";
        // force the player to remount with the new URL
        useStore.setState({ currentVideo: null });
        setTimeout(() => useStore.setState({ currentVideo: id }), 0);
      }} />
    </>
  );
}
