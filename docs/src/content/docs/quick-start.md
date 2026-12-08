---
title: Quick start
description: A camera recorder with preview, pause, and playback.
---

```tsx
import { useEffect, useRef } from 'react';
import { useMediaStream, useMediaRecording } from 'use-media-recording';

export function Recorder() {
  const camera = useMediaStream();
  const recorder = useMediaRecording(camera.stream);

  const preview = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (preview.current) preview.current.srcObject = camera.stream;
  }, [camera.stream]);

  if (!camera.stream) return <button onClick={camera.start}>Turn on camera</button>;

  return (
    <>
      <video ref={preview} autoPlay muted playsInline />

      {recorder.status === 'idle' || recorder.status === 'stopped' ? (
        <button onClick={recorder.start}>Record</button>
      ) : (
        <>
          <button onClick={recorder.isPaused ? recorder.resume : recorder.pause}>
            {recorder.isPaused ? 'Resume' : 'Pause'}
          </button>
          <button onClick={recorder.stop}>Stop</button>
          <span>{Math.floor(recorder.duration / 1000)}s</span>
        </>
      )}

      {recorder.recordingUrl && (
        <>
          <video src={recorder.recordingUrl} controls />
          <button onClick={() => recorder.download()}>Download</button>
        </>
      )}

      {recorder.error && <p>{recorder.error.message}</p>}
    </>
  );
}
```

There is no cleanup to write. Unmounting stops the recorder, and `use-media-stream` turns the camera
off.

## Getting the file

`stop()` resolves once the final chunk is in, so you can upload straight from it:

```ts
const media = await recorder.stop();
if (media) await fetch('/upload', { method: 'POST', body: media.blob });
```

The same `RecordedMedia` is in `recorder.recording`, with an object URL in `recorder.recordingUrl`
that is revoked for you when it is replaced or the component unmounts.

For anything longer than a few minutes, upload as you go instead — see
[Uploading chunks](../guides/uploading-chunks/).
