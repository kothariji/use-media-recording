---
title: Recording
description: The recording lifecycle, status, duration, and why a recording stopped.
---

## Status

`status` is one of:

| Status | Meaning |
|---|---|
| `idle` | Nothing recorded yet, or `reset()` was called |
| `recording` | Recording |
| `paused` | Paused; the recorder and stream stay open |
| `stopping` | `stop()` was called and the final chunk is on its way |
| `stopped` | Finished; `recording` and `recordingUrl` are set |

`isRecording` and `isPaused` are shorthands. `stopping` is usually a few milliseconds, but
disable your buttons for it: `start()` returns `false` until the previous recording has finished.

## Starting

`start()` records the stream you passed to the hook, and returns `true` if recording began. If it
could not, it returns `false` and puts the reason in `error`:

| `error.name` | Cause |
|---|---|
| `NotSupportedError` | No `MediaRecorder`, or none of your `mimeType` values can be recorded |
| `InvalidStateError` | No stream, or all of its tracks have ended |

Nothing the hook does throws.

## Duration

`duration` is milliseconds of recorded time, excluding pauses, updated every second. It is also
on the finished `recording` and on every chunk.

## Why it stopped

`stopReason` says what ended the last recording, and `onStop(media, reason)` receives the same:

| `stopReason` | Cause |
|---|---|
| `manual` | `stop()` |
| `max-duration` | [`maxDuration`](../limits/) reached |
| `max-size` | [`maxSize`](../limits/) reached |
| `stream-ended` | A track ended on its own (camera unplugged, permission revoked, screen share stopped from the browser bar), or the browser stopped the recorder |
| `stream-changed` | You passed a different stream, or `null` |
| `unmount` | The component unmounted |
| `error` | The recorder failed; see `error` |

In an exam or interview, anything other than `manual` and `max-duration` is usually worth flagging.

```ts
useMediaRecording(stream, {
  onStop: (media, reason) => {
    if (reason === 'stream-ended') reportIncident('camera disconnected');
  },
});
```

## Switching cameras

A `MediaRecorder` is bound to the stream it started with. If the stream changes — for example
`updateMediaDeviceConstraints({ ..., resetStream: true })` in `use-media-stream` — the recording
stops with `stream-changed`, and keeps everything recorded so far. Start a new one on the new
stream if you need to carry on.

## Unmounting

Unmounting stops the recorder rather than abandoning it. The final chunk still reaches `onChunk`,
and `onStop` is still called with reason `unmount`, so an upload in progress can finish. No object
URL is created after unmount.

## Starting again

Calling `start()` after a recording replaces it: the old `recordingUrl` is revoked. Call `reset()`
to discard a finished recording and return to `idle` without starting another.
