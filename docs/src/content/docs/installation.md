---
title: Installation
description: Install use-media-recording, and how it relates to use-media-stream.
---

```sh
npm install use-media-recording
```

React 16.8 or newer is required, as a peer dependency.

## The camera comes with it

`use-media-recording` records a `MediaStream`; it does not open the camera itself. Getting that
stream — permissions, device choice, cleanup — is the job of
[`use-media-stream`](https://kothariji.github.io/use-media-stream/), which is a dependency of this
package and re-exported from it:

```ts
import { useMediaStream, useMediaRecording } from 'use-media-recording';
```

That is the same function as `import { useMediaStream } from 'use-media-stream'`, not a copy. If you
also install `use-media-stream` directly, npm resolves both to one copy as long as the versions are
compatible. If you never import `useMediaStream`, your bundler drops it.

## Any stream works

The hook takes whatever `MediaStream` you pass, so screen recording or a canvas works the same way:

```ts
const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
const recorder = useMediaRecording(screen);
```

## What ships

- ES modules and CommonJS, with types for both, resolved through an `exports` map.
- `sideEffects: false`, so unused exports are tree-shaken.
- Safe to render on the server: `isSupported` is `false` there, and nothing touches browser APIs
  until you call a function.
