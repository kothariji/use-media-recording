# use-media-recording

[![npm](https://img.shields.io/npm/v/use-media-recording)](https://www.npmjs.com/package/use-media-recording)
[![CI](https://github.com/kothariji/use-media-recording/actions/workflows/ci.yml/badge.svg)](https://github.com/kothariji/use-media-recording/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/use-media-recording)](./LICENSE)

A React hook for recording a `MediaStream` — with pause and resume, chunked uploads, duration and
size limits, and a recorder that stops itself when the camera goes away or the component unmounts.

**[Documentation](https://kothariji.github.io/use-media-recording/)** ·
**[Live demo](https://kothariji.github.io/use-media-recording/demo/)**

```sh
npm install use-media-recording
```

```tsx
import { useMediaStream, useMediaRecording } from 'use-media-recording';

function Recorder() {
  const camera = useMediaStream();
  const recorder = useMediaRecording(camera.stream, {
    timeslice: 5000,
    onChunk: ({ data, index, isFinal }) => upload(data, index, isFinal),
    onStop: (media, reason) => console.log('stopped:', reason),
  });

  if (!camera.stream) return <button onClick={camera.start}>Camera on</button>;

  return (
    <>
      <button onClick={recorder.start} disabled={recorder.status !== 'idle' && recorder.status !== 'stopped'}>
        Record
      </button>
      <button onClick={recorder.isPaused ? recorder.resume : recorder.pause}>
        {recorder.isPaused ? 'Resume' : 'Pause'}
      </button>
      <button onClick={recorder.stop}>Stop</button>
      <span>{Math.floor(recorder.duration / 1000)}s</span>
      {recorder.recordingUrl && <video src={recorder.recordingUrl} controls />}
    </>
  );
}
```

`useMediaStream` comes from [use-media-stream](https://github.com/kothariji/use-media-stream), a
dependency of this package, re-exported so one install covers both. The hook records any stream,
so `getDisplayMedia()` or a canvas stream works too.

## Features

- **Upload while recording** — numbered chunks every `timeslice` ms via `onChunk`, and
  `retainChunks: false` so a two-hour session is not held in memory.
- **Knows why it stopped** — `stopReason` is `manual`, `max-duration`, `max-size`, `stream-ended`,
  `stream-changed`, `unmount` or `error`.
- **Pause that means pause** — `duration` and `maxDuration` count recorded time only.
- **Cleans up** — stops on unmount (still delivering the final chunk), revokes its object URLs.
- **Picks a format that plays** — WebM, MP4 on Safari, audio formats for audio-only streams.
- **Snapshots** — `captureFrame(stream)` returns a still image.
- **Typed and small** — ESM + CommonJS, tree-shakable, SSR-safe, ~5 KB gzipped, 100% branch coverage.

## API

```ts
const {
  status, // 'idle' | 'recording' | 'paused' | 'stopping' | 'stopped'
  isRecording, isPaused, isSupported,
  duration, size, chunkCount, mimeType,
  recording, recordingUrl, stopReason, error,
  start, stop, pause, resume, requestData, reset, download,
} = useMediaRecording(stream, {
  mimeType, videoBitsPerSecond, audioBitsPerSecond, bitsPerSecond,
  timeslice, maxDuration, maxSize, retainChunks,
  onStart, onPause, onResume, onChunk, onStop, onError,
});
```

Full reference: [kothariji.github.io/use-media-recording/reference/api](https://kothariji.github.io/use-media-recording/reference/api/)

## Development

```sh
npm install
npm run check          # typecheck + tests
npm run docs           # docs site and playground at localhost:4321
npm run verify:package # pack, install, and load the tarball like a consumer
```

Releases publish from CI: `npm version <bump> && git push --follow-tags`.

## License

MIT
