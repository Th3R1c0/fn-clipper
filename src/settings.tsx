import { Drawer } from "vaul";
import * as Slider from "@radix-ui/react-slider";
import clsx from "clsx";
import { Settings2, Volume2, VolumeX } from "lucide-react";
import { ctl } from "./player";
import { useStore, type Settings } from "./store";

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-4">
      <div>
        <div className="font-semibold">{title}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

function Choice<T extends number>({ value, options, onChange, unit = "" }: {
  value: T; options: T[]; onChange: (v: T) => void; unit?: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o} onClick={() => onChange(o)}
          className={clsx("h-10 min-w-12 rounded-lg px-3 font-mono text-sm font-bold tnum active:scale-95",
            o === value ? "bg-accent text-accent-fg" : "bg-surface")}>
          {o}{unit}
        </button>
      ))}
    </div>
  );
}

function Toggle({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3">
      <span className="font-semibold">{label}</span>
      <button id={id} role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={clsx("relative h-7 w-12 shrink-0 rounded-full transition", checked ? "bg-accent" : "bg-line")}>
        <span className={clsx("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all", checked ? "left-6" : "left-1")} />
      </button>
    </label>
  );
}

export function SettingsDrawer() {
  const { settings, fps, setFps, setSettings, resetSettings } = useStore();
  const set = (patch: Partial<Settings>) => {
    setSettings(patch);
    if ("volume" in patch || "muted" in patch) ctl.applyVolume();
    if ("defaultRate" in patch) ctl.setRate(patch.defaultRate!);
  };
  return (
    <Drawer.Root>
      <Drawer.Trigger aria-label="Playback settings" className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2">
        <Settings2 size={19} />
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90vh] max-w-xl flex-col rounded-t-3xl bg-surface pb-[max(16px,env(safe-area-inset-bottom))] outline-none">
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-line" />
          <div className="flex items-baseline justify-between px-5 pt-4">
            <Drawer.Title className="text-xl font-bold">Playback settings</Drawer.Title>
            <button onClick={() => { resetSettings(); ctl.applyVolume(); }} className="text-sm font-semibold text-muted">Reset</button>
          </div>
          <Drawer.Description className="px-5 pt-1 text-sm text-muted">Saved in this browser and applied to every video.</Drawer.Description>
          <div className="flex flex-col gap-2 overflow-y-auto px-5 py-4">
            <Row title="Starting speed" hint="Each video opens at this speed.">
              <Choice value={settings.defaultRate} options={SPEEDS} onChange={(v) => set({ defaultRate: v })} unit="×" />
            </Row>

            <Row title="Volume">
              <div className="flex items-center gap-3">
                <button onClick={() => set({ muted: !settings.muted })} aria-label={settings.muted ? "Unmute" : "Mute"}
                  className={clsx("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", settings.muted ? "bg-accent text-accent-fg" : "bg-surface")}>
                  {settings.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
                </button>
                <Slider.Root className="relative flex h-10 w-full touch-none select-none items-center" min={0} max={100} step={5}
                  value={[settings.volume]} onValueChange={([v]) => set({ volume: v, muted: false })} aria-label="Volume">
                  <Slider.Track className="relative h-2.5 grow rounded-full bg-surface"><Slider.Range className="absolute h-full rounded-full bg-accent" /></Slider.Track>
                  <Slider.Thumb className="block h-7 w-7 rounded-full border-4 border-accent bg-surface shadow" />
                </Slider.Root>
                <span className="w-10 text-right font-mono text-sm tnum">{settings.muted ? "off" : settings.volume}</span>
              </div>
            </Row>

            <Row title="Frame rate for frame steps" hint="Match your video. Most 1v1 uploads are 60 fps.">
              <Choice value={fps} options={[30, 60] as (30 | 60)[]} onChange={setFps} unit=" fps" />
            </Row>

            <Row title="Small skip" hint="The inner buttons in the Buttons view.">
              <Choice value={settings.smallJump} options={[0.25, 0.5, 1, 2]} onChange={(v) => set({ smallJump: v })} unit="s" />
            </Row>
            <Row title="Big skip" hint="The outer buttons in the Buttons view.">
              <Choice value={settings.bigJump} options={[3, 5, 10, 15]} onChange={(v) => set({ bigJump: v })} unit="s" />
            </Row>
            <Row title="Wheel, inner ring" hint="How far one full turn moves.">
              <Choice value={settings.wheelFine} options={[0.5, 1, 2]} onChange={(v) => set({ wheelFine: v })} unit="s" />
            </Row>
            <Row title="Wheel, outer edge">
              <Choice value={settings.wheelCoarse} options={[5, 10, 30]} onChange={(v) => set({ wheelCoarse: v })} unit="s" />
            </Row>

            <Toggle id="pause-on-start" label="Pause when I start a move" checked={settings.pauseOnStart} onChange={(v) => set({ pauseOnStart: v })} />
            <Toggle id="play-after-pick" label="Play again after I pick the move" checked={settings.playAfterPick} onChange={(v) => set({ playAfterPick: v })} />
            <Toggle id="remember-pos" label="Reopen videos where I left off" checked={settings.rememberPosition} onChange={(v) => set({ rememberPosition: v })} />
            <p className="px-1 pt-1 text-xs text-muted">Captions are always turned off.</p>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
