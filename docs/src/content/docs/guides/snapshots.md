---
title: Snapshots
description: Capture a still frame from any stream.
---

```ts
import { captureFrame } from 'use-media-recording';

const photo = await captureFrame(camera.stream, { width: 640 });
```

`captureFrame(stream, options)` returns an image `Blob` of the current frame. It works on any
stream with a live video track, recording or not, and does not interrupt either.

| Option | Default | |
|---|---|---|
| `type` | `'image/jpeg'` | Any type `canvas.toBlob` supports |
| `quality` | `0.92` | 0–1, for lossy types |
| `width` | the video's width | Height follows the aspect ratio |

Unlike the hook, it is a plain async function and **rejects** on failure — `InvalidStateError` for
a stream with no live video track.

## Periodic snapshots

```ts
useEffect(() => {
  if (!recorder.isRecording || !camera.stream) return;
  const id = setInterval(async () => {
    upload(await captureFrame(camera.stream!, { width: 320 }));
  }, 30_000);
  return () => clearInterval(id);
}, [recorder.isRecording, camera.stream]);
```
