---
title: Limits
description: Stop automatically after a duration or a size.
---

```ts
useMediaRecording(stream, {
  maxDuration: 60 * 60 * 1000, // one hour of recorded time
  maxSize: 500 * 1024 * 1024, // 500 MB
});
```

Hitting either stops the recording as if you had called `stop()`, with `stopReason` set to
`max-duration` or `max-size`. Everything recorded is kept.

## `maxDuration`

Counts recorded time only: pausing stops the clock, and resuming picks up where it left off. So a
five-minute limit with a ten-minute pause in the middle still records five minutes.

## `maxSize`

The recorder only reports size as chunks arrive, so the check runs per chunk and the final size
can overshoot by up to one chunk. If you set `maxSize` without `timeslice`, the hook uses a
`timeslice` of one second; set your own for coarser or finer checks.
