---
title: Formats
description: Choosing a container, codecs, and bitrate.
---

## Defaults

With no `mimeType`, the hook uses the first of these the browser supports:

| Stream has video | Audio only |
|---|---|
| `video/webm;codecs=vp9,opus` | `audio/webm;codecs=opus` |
| `video/webm;codecs=vp8,opus` | `audio/webm` |
| `video/webm` | `audio/mp4` |
| `video/mp4;codecs=avc1,mp4a` | `audio/ogg;codecs=opus` |
| `video/mp4` | |

Chrome, Edge and Firefox get WebM. Safari gets MP4. If none are supported, the browser chooses.

`mimeType` reports the type actually in use once recording starts, which can include codecs the
browser added.

## Choosing your own

Pass a string, or a list in order of preference:

```ts
useMediaRecording(stream, { mimeType: ['video/mp4;codecs=avc1', 'video/webm'] });
```

Unlike the defaults, an explicit `mimeType` is a requirement: if none of the values can be
recorded, `start()` fails with `NotSupportedError` instead of quietly recording something else.

To check before rendering anything:

```ts
import { getSupportedMimeType } from 'use-media-recording';

getSupportedMimeType(['video/mp4', 'video/webm']); // 'video/webm' in Chrome, or undefined
```

## Bitrate

`videoBitsPerSecond`, `audioBitsPerSecond`, and `bitsPerSecond` pass straight to `MediaRecorder`.
Browsers treat them as targets. For a 720p webcam, 1–2.5 Mbps is a reasonable range; an hour at
1 Mbps is about 450 MB.

## File names

`download()` names the file `recording-<timestamp>.<ext>`, with the extension taken from the
`mimeType` (`webm`, `mp4`, `ogg`, `mkv`). Pass a name to override it.
