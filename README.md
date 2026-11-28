# fn-clipper

A phone-first web app for labelling Fortnite moves (peanut butter edits, quad edits, side jumps...) in YouTube videos or local clips, frame by frame. The labels export as a CSV that trains [edit-spotter](https://claude.ai/code/project/chan_01Ra42vazV67MSBWQvyyDVSe).

## Use

1. Paste a YouTube link (or open a video file from your phone or computer).
2. Find the first frame of a move and press **Start a move here**, then pick the move.
3. Press play, then **End** when the move finishes.
4. Open the list button (top right) to switch videos, export the CSV or back up your labels.

**Viewer** (grid button, or `/#/viewer`): stats per move, every video with a status (To do, New, In dev, Done), and a player that jumps straight to each clip with Once, Loop or Play all. Paste a link there to save a video for later. A video moves to In dev when you label its first move.

**Settings** (sliders button): starting speed, volume and mute, skip sizes, wheel sizes, frame rate, pause on start, play after picking a move, and reopening videos where you left off. The eye button hides the style tabs. Captions are always off.

Controls have their own switchers: **Buttons**, **Wheel** (a jog wheel; inner ring 1 turn = 1 s, outer edge 1 turn = 10 s), **Timeline** (a zoomable filmstrip you drag) and **Swipe** (tap to play, slide to scrub). Speed can be set with **Chips**, a **Dial** or a **Slider**.

Keyboard on desktop: Space play/pause, ←/→ one frame, Shift+←/→ ten frames, M start or end a move.

Labels are saved in this browser (localStorage). Export a backup before clearing site data or switching devices.

YouTube's player only allows speeds from 0.25× to 2× and seeks to the nearest frame it can. Local files step exact frames and go down to 0.1×.

## Develop

```bash
npm install
npm run dev      # opens on your network too, so you can test on your phone
npm run build
```

## Deploy

On Vercel: Add New > Project > import `fn-clipper`. It detects Vite; keep the defaults (build `npm run build`, output `dist`).

Built with React 19, Vite, Tailwind 4, Motion, Vaul (bottom sheets), Radix (slider, toggle group), @use-gesture, react-youtube, Zustand, Sonner and Lucide.
