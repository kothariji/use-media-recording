---
title: API
description: Everything use-media-recording exports.
---

## `useMediaRecording(stream, options?)`

```ts
const recorder = useMediaRecording(stream: MediaStream | null | undefined, options?: UseMediaRecordingOptions);
```

Also the default export.

### Options

All optional. Callbacks are read when they fire, so pass inline functions freely — no
`useCallback` needed.

| Option | Type | Default | |
|---|---|---|---|
| `mimeType` | `string \| readonly string[]` | WebM, MP4 fallback | See [Formats](../../guides/formats/) |
| `videoBitsPerSecond` | `number` | browser | |
| `audioBitsPerSecond` | `number` | browser | |
| `bitsPerSecond` | `number` | browser | |
| `timeslice` | `number` (ms) | none; `1000` with `maxSize` | Emit a chunk this often |
| `maxDuration` | `number` (ms) | none | Recorded time, pauses excluded |
| `maxSize` | `number` (bytes) | none | Checked per chunk |
| `retainChunks` | `boolean` | `true` | `false` keeps nothing in memory |
| `onStart` | `() => void` | | |
| `onPause` | `() => void` | | |
| `onResume` | `() => void` | | |
| `onChunk` | `(chunk: RecordingChunk) => void` | | Also after unmount |
| `onStop` | `(media: RecordedMedia \| null, reason: StopReason) => void` | | Once per recording |
| `onError` | `(error: Error) => void` | | |

### State

| Field | Type | |
|---|---|---|
| `status` | `RecordingStatus` | `'idle' \| 'recording' \| 'paused' \| 'stopping' \| 'stopped'` |
| `isRecording` | `boolean` | `status === 'recording'` |
| `isPaused` | `boolean` | `status === 'paused'` |
| `isSupported` | `boolean` | `MediaRecorder` exists; `false` on the server |
| `duration` | `number` | ms recorded, pauses excluded; updates each second |
| `size` | `number` | Bytes so far |
| `chunkCount` | `number` | Chunks emitted so far |
| `mimeType` | `string \| null` | The type in use, once started |
| `recording` | `RecordedMedia \| null` | The finished recording |
| `recordingUrl` | `string \| null` | Object URL for `recording`; revoked for you |
| `stopReason` | `StopReason \| null` | Why the last recording ended |
| `error` | `Error \| null` | The last failure |

### Functions

All referentially stable.

| Function | Returns | |
|---|---|---|
| `start()` | `boolean` | `false` if it could not start; reason in `error` |
| `stop()` | `Promise<RecordedMedia \| null>` | Resolves after the final chunk |
| `pause()` | `void` | No-op unless recording |
| `resume()` | `void` | No-op unless paused |
| `requestData()` | `void` | Emit buffered data as a chunk now |
| `reset()` | `void` | Discard the recording, back to `idle`. No-op while recording |
| `download(filename?)` | `boolean` | Save `recording` as a file; `false` if there is none |

## `captureFrame(stream, options?)`

`Promise<Blob>` — a still of the current video frame. See [Snapshots](../../guides/snapshots/).

## `getSupportedMimeType(candidates?)`

`string | undefined` — the first candidate this browser can record. Defaults to the video list.

## `useMediaStream`

Re-exported from [`use-media-stream`](https://kothariji.github.io/use-media-stream/reference/api/).

## Types

```ts
type RecordingStatus = 'idle' | 'recording' | 'paused' | 'stopping' | 'stopped';

type StopReason =
  | 'manual' | 'max-duration' | 'max-size'
  | 'stream-ended' | 'stream-changed' | 'unmount' | 'error';

interface RecordingChunk {
  data: Blob;
  index: number;
  duration: number;
  isFinal: boolean;
}

interface RecordedMedia {
  blob: Blob;
  mimeType: string;
  duration: number;
  size: number;
}
```

Also exported: `UseMediaRecordingOptions`, `UseMediaRecordingReturn`, `CaptureFrameOptions`,
`UseMediaStreamProps`, `UseMediaStreamReturn`.
