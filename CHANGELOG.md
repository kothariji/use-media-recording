# [1.0.0](https://github.com/kothariji/use-media-recording/compare/v0.0.0...v1.0.0) (2026-12-08)

First release.

### Features

- **`useMediaRecording(stream, options)`** records any `MediaStream`, with `start`, `stop`, `pause`, `resume`, `requestData`, `reset` and `download`. Handlers are referentially stable and callbacks are read when they fire, so nothing needs `useCallback`.
- **Chunked recording** through `timeslice` and `onChunk`, with numbered chunks and an `isFinal` flag, and `retainChunks: false` to keep long sessions out of memory.
- **Limits**: `maxDuration` (recorded time, pauses excluded) and `maxSize`.
- **`stopReason`** says why a recording ended: `manual`, `max-duration`, `max-size`, `stream-ended`, `stream-changed`, `unmount` or `error`.
- **Lifecycle handled**: stops when a track ends, when the stream changes, and on unmount — still delivering the final chunk and `onStop` afterwards. Object URLs are revoked for you.
- **Format selection**: WebM with an MP4 fallback for Safari, audio formats for audio-only streams, or your own preference list. `getSupportedMimeType()` is exported.
- **`captureFrame(stream)`** grabs a still image from any stream.
- **`useMediaStream`** re-exported from `use-media-stream`, a dependency, so one install covers camera and recorder.
- ESM and CommonJS builds with types, `sideEffects: false`, server-render safe, about 5 KB gzipped.

### Internal

- 62 tests, 100% statement and branch coverage; key behaviours mutation-checked.
- Documentation site with a live playground.
