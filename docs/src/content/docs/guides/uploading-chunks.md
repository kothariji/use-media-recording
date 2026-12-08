---
title: Uploading chunks
description: Send a long recording to your server while it is still being recorded.
---

By default the hook gathers the whole recording and hands it over at the end. For anything long —
an exam, an interview, a lecture — that is the wrong shape: hours of video in memory, and nothing
saved if the tab crashes.

Set `timeslice` and the recorder emits a chunk every that many milliseconds:

```tsx
const recorder = useMediaRecording(camera.stream, {
  timeslice: 5000,
  retainChunks: false,
  onChunk: ({ data, index, isFinal }) => {
    uploadQueue.push({ sessionId, index, data, isFinal });
  },
});
```

Each chunk has:

| Field | |
|---|---|
| `data` | A `Blob` of encoded media |
| `index` | Its position, from 0. Upload order is not guaranteed; reassemble by index |
| `duration` | Milliseconds recorded when it was emitted |
| `isFinal` | `true` on the last chunk of the recording |

Concatenating every chunk in `index` order gives a playable file — on the server, just append them.
Individual chunks after the first are **not** playable on their own: only the first carries the
container header.

## `retainChunks: false`

With chunks uploaded as they arrive, there is no reason to also keep them. `retainChunks: false`
drops each one after `onChunk`, so memory stays flat however long the session runs. `recording`
and `recordingUrl` are then `null`, and `onStop` receives `null` for the media; `size`,
`duration` and `stopReason` still work.

## Don't lose the end

The last chunk is the easiest one to lose. The hook delivers it however the recording ends —
`stop()`, a limit, an unplugged camera, and **unmount** included. `onChunk` and `onStop` are read
from your latest render when they fire, so they still run after the component has gone.

Mark the session complete on `isFinal`, not on `onStop`, if your upload and stop handling are
separate.

## Flushing on demand

`requestData()` emits whatever is buffered as a chunk now, without waiting for the next
`timeslice` — useful before a navigation you know is coming.

## Proctoring checklist

- `timeslice` of a few seconds, `retainChunks: false`, upload in `onChunk`.
- Treat a `stopReason` of `stream-ended` or `stream-changed` as an incident.
- `maxDuration` set to the exam length, so a forgotten stop does not record forever.
- Periodic [snapshots](../snapshots/) if you also want stills.
