import { useEffect, useRef, useState } from 'react';
import { defaultMimeTypes, extensionFor, getSupportedMimeType } from './mime.js';
import type { RecordedMedia, RecordingStatus, StopReason, UseMediaRecordingOptions } from './types.js';

/** How often `duration` re-renders while recording. */
const TICK_MS = 1000;

const toError = (value: unknown): Error => (value instanceof Error ? value : new Error(String(value)));

/** Everything about one recording. Lives outside React so it can finish after an unmount. */
interface Session {
  recorder: MediaRecorder;
  stream: MediaStream;
  mimeType: string;
  retain: boolean;
  chunks: Blob[];
  index: number;
  size: number;
  /** Milliseconds banked from finished segments; a segment ends at pause or stop. */
  elapsed: number;
  segmentStart: number | null;
  reason: StopReason | null;
  waiters: Array<(media: RecordedMedia | null) => void>;
  ticker?: ReturnType<typeof setInterval>;
  maxDurationTimer?: ReturnType<typeof setTimeout>;
  detachTracks: () => void;
}

const elapsedOf = (s: Session): number => s.elapsed + (s.segmentStart === null ? 0 : Date.now() - s.segmentStart);

const bankSegment = (s: Session): void => {
  s.elapsed = elapsedOf(s);
  s.segmentStart = null;
};

const clearTimers = (s: Session): void => {
  clearInterval(s.ticker);
  clearTimeout(s.maxDurationTimer);
  s.ticker = s.maxDurationTimer = undefined;
};

/**
 * Records a `MediaStream` — from `useMediaStream`, `getDisplayMedia`, a canvas, anything.
 *
 * Nothing throws: failures land in `error`. Handlers are referentially stable, and callbacks in
 * `options` are read when they fire, so they need no `useCallback`.
 */
const useMediaRecording = (stream: MediaStream | null | undefined, options: UseMediaRecordingOptions = {}) => {
  const isSupported = typeof MediaRecorder !== 'undefined';

  // Latest values for the stable handlers below to read.
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const streamRef = useRef(stream);
  streamRef.current = stream;

  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [duration, setDuration] = useState(0);
  const [size, setSize] = useState(0);
  const [chunkCount, setChunkCount] = useState(0);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [recording, setRecording] = useState<RecordedMedia | null>(null);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [stopReason, setStopReason] = useState<StopReason | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const sessionRef = useRef<Session | null>(null);
  // Mirrors of state, for handlers that must not wait for a render.
  const recordingRef = useRef<RecordedMedia | null>(null);
  const urlRef = useRef<string | null>(null);
  // Inverted ("unmounted", not "mounted") so a child's effect can call start() before ours runs.
  const unmountedRef = useRef(false);

  // Built once: every handler reads refs, so none of them needs to change identity.
  const api = useRef<ReturnType<typeof createApi> | null>(null);
  const createApi = () => {
    const live = () => !unmountedRef.current;

    const revokeUrl = () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    };

    const reportError = (e: Error) => {
      if (live()) setError(e);
      optionsRef.current.onError?.(e);
    };

    const failStart = (e: Error): false => {
      reportError(e);
      return false;
    };

    const requestStop = (s: Session, reason: StopReason) => {
      if (s.recorder.state === 'inactive') return;
      s.reason ??= reason;
      bankSegment(s);
      clearTimers(s);
      if (live()) {
        setStatus('stopping');
        setDuration(s.elapsed);
      }
      s.recorder.stop(); // the final chunk, then `stop`, arrive asynchronously
    };

    /** Starts the clock for a segment: the duration ticker and the remaining `maxDuration`. */
    const runClock = (s: Session) => {
      clearTimers(s);
      s.segmentStart = Date.now();
      s.ticker = setInterval(() => live() && setDuration(elapsedOf(s)), TICK_MS);
      const max = optionsRef.current.maxDuration;
      if (max !== undefined) {
        s.maxDurationTimer = setTimeout(() => requestStop(s, 'max-duration'), Math.max(0, max - s.elapsed));
      }
    };

    const onData = (s: Session, data: Blob) => {
      // `stop()` sets the state to inactive before the last dataavailable fires.
      const isFinal = s.recorder.state === 'inactive';
      if (data.size === 0 && !isFinal) return;

      const index = s.index++;
      s.size += data.size;
      if (s.retain) s.chunks.push(data);
      if (live()) {
        setSize(s.size);
        setChunkCount(s.index);
      }
      optionsRef.current.onChunk?.({ data, index, duration: elapsedOf(s), isFinal });

      const max = optionsRef.current.maxSize;
      if (max !== undefined && s.size >= max) requestStop(s, 'max-size');
    };

    const finish = (s: Session) => {
      sessionRef.current = null; // start() refuses while a session exists, so this is always `s`
      clearTimers(s);
      s.detachTracks();
      bankSegment(s);

      // A stop nobody asked for: the browser ends the recorder when its stream goes inactive.
      const reason = s.reason ?? 'stream-ended';
      const media: RecordedMedia | null = s.retain
        ? { blob: new Blob(s.chunks, { type: s.mimeType }), mimeType: s.mimeType, duration: s.elapsed, size: s.size }
        : null;
      s.chunks = [];
      recordingRef.current = media;

      if (live()) {
        revokeUrl();
        // Created only while mounted: after unmount nothing would ever revoke it.
        if (media) urlRef.current = URL.createObjectURL(media.blob);
        setRecordingUrl(urlRef.current);
        setRecording(media);
        setDuration(s.elapsed);
        setStopReason(reason);
        setStatus('stopped');
      }

      optionsRef.current.onStop?.(media, reason);
      s.waiters.forEach((resolve) => resolve(media));
    };

    /** Starts recording the current stream. Returns `false`, with the reason in `error`, if it could not. */
    const start = (): boolean => {
      if (sessionRef.current) return false;
      const opts = optionsRef.current;
      const target = streamRef.current;

      if (typeof MediaRecorder === 'undefined') {
        return failStart(new DOMException('MediaRecorder is not supported in this browser', 'NotSupportedError'));
      }
      if (!target || !target.getTracks().some((track) => track.readyState === 'live')) {
        return failStart(new DOMException('There is no live stream to record', 'InvalidStateError'));
      }

      const resolved = getSupportedMimeType(opts.mimeType ?? defaultMimeTypes(target));
      // An explicit request that cannot be met is an error; with the defaults, let the browser pick.
      if (opts.mimeType !== undefined && !resolved) {
        const asked = typeof opts.mimeType === 'string' ? opts.mimeType : opts.mimeType.join(', ');
        return failStart(new DOMException(`This browser cannot record ${asked}`, 'NotSupportedError'));
      }

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(target, {
          mimeType: resolved,
          audioBitsPerSecond: opts.audioBitsPerSecond,
          videoBitsPerSecond: opts.videoBitsPerSecond,
          bitsPerSecond: opts.bitsPerSecond,
        });
      } catch (e) {
        return failStart(toError(e));
      }

      const tracks = target.getTracks();
      const s: Session = {
        recorder,
        stream: target,
        mimeType: resolved ?? '',
        retain: opts.retainChunks ?? true,
        chunks: [],
        index: 0,
        size: 0,
        elapsed: 0,
        segmentStart: null,
        reason: null,
        waiters: [],
        detachTracks: () => tracks.forEach((track) => track.removeEventListener('ended', onTrackEnded)),
      };
      // A track ending (camera unplugged) does not always stop the recorder, so stop it ourselves.
      const onTrackEnded = () => requestStop(s, 'stream-ended');

      recorder.addEventListener('dataavailable', (event) => onData(s, event.data));
      recorder.addEventListener('stop', () => finish(s));
      recorder.addEventListener('error', (event) => {
        const cause = (event as Event & { error?: unknown }).error;
        s.reason ??= 'error';
        reportError(cause ? toError(cause) : new DOMException('Recording failed', 'UnknownError'));
        requestStop(s, 'error');
      });

      const timeslice = opts.timeslice ?? (opts.maxSize !== undefined ? 1000 : undefined);
      try {
        recorder.start(timeslice);
      } catch (e) {
        return failStart(toError(e));
      }
      tracks.forEach((track) => track.addEventListener('ended', onTrackEnded));

      // The recorder reports the codecs it actually chose once started.
      s.mimeType = recorder.mimeType || s.mimeType;
      sessionRef.current = s;
      revokeUrl();
      recordingRef.current = null;

      setError(null);
      setStatus('recording');
      setDuration(0);
      setSize(0);
      setChunkCount(0);
      setMimeType(s.mimeType);
      setRecording(null);
      setRecordingUrl(null);
      setStopReason(null);

      runClock(s);
      opts.onStart?.();
      return true;
    };

    /** Stops recording. Resolves once the final chunk is in, with the recording (or `null`). */
    const stop = (): Promise<RecordedMedia | null> => {
      const s = sessionRef.current;
      if (!s) return Promise.resolve(null);
      return new Promise((resolve) => {
        s.waiters.push(resolve);
        requestStop(s, 'manual');
      });
    };

    const pause = (): void => {
      const s = sessionRef.current;
      if (s?.recorder.state !== 'recording') return;
      s.recorder.pause();
      bankSegment(s);
      clearTimers(s);
      setStatus('paused');
      setDuration(s.elapsed);
      optionsRef.current.onPause?.();
    };

    const resume = (): void => {
      const s = sessionRef.current;
      if (s?.recorder.state !== 'paused') return;
      s.recorder.resume();
      runClock(s);
      setStatus('recording');
      optionsRef.current.onResume?.();
    };

    /** Emits the data buffered so far as a chunk now, without waiting for `timeslice`. */
    const requestData = (): void => {
      const s = sessionRef.current;
      if (s && s.recorder.state !== 'inactive') s.recorder.requestData();
    };

    /** Discards the finished recording and returns to `idle`. Does nothing while recording. */
    const reset = (): void => {
      if (sessionRef.current) return;
      revokeUrl();
      recordingRef.current = null;
      setStatus('idle');
      setDuration(0);
      setSize(0);
      setChunkCount(0);
      setMimeType(null);
      setRecording(null);
      setRecordingUrl(null);
      setStopReason(null);
      setError(null);
    };

    /** Saves the finished recording as a file. Returns `false` if there is nothing to save. */
    const download = (filename?: string): boolean => {
      const media = recordingRef.current;
      if (!media || !urlRef.current) return false;
      const link = document.createElement('a');
      link.href = urlRef.current;
      link.download =
        filename ?? `recording-${new Date().toISOString().replace(/[:.]/g, '-')}.${extensionFor(media.mimeType)}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return true;
    };

    const teardown = () => {
      const s = sessionRef.current;
      // Stop, don't abandon: the final chunk still reaches onChunk and onStop after unmount.
      if (s) requestStop(s, 'unmount');
      revokeUrl();
    };

    return { start, stop, pause, resume, requestData, reset, download, requestStop, teardown };
  };
  api.current ??= createApi();
  const { start, stop, pause, resume, requestData, reset, download, requestStop, teardown } = api.current;

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      teardown();
    };
  }, [teardown]);

  // The recorder is bound to the stream it started with; a new one cannot be spliced in.
  useEffect(() => {
    const s = sessionRef.current;
    if (s && s.stream !== stream) requestStop(s, 'stream-changed');
  }, [stream, requestStop]);

  return {
    status,
    isRecording: status === 'recording',
    isPaused: status === 'paused',
    isSupported,

    /** Milliseconds recorded, excluding paused time. Updates every second while recording. */
    duration,
    /** Bytes recorded so far. Grows per chunk, so only while recording if `timeslice` is set. */
    size,
    chunkCount,
    /** The container and codecs actually in use, once started. */
    mimeType,

    recording,
    /** An object URL for `recording`, for a `<video src>`. Revoked for you. */
    recordingUrl,
    stopReason,
    error,

    start,
    stop,
    pause,
    resume,
    requestData,
    reset,
    download,
  };
};

/** Everything the hook returns. Derived, so it cannot drift from the implementation. */
export type UseMediaRecordingReturn = ReturnType<typeof useMediaRecording>;

export { captureFrame } from './capture-frame.js';
export type { CaptureFrameOptions } from './capture-frame.js';
export { getSupportedMimeType } from './mime.js';
export type { RecordedMedia, RecordingChunk, RecordingStatus, StopReason, UseMediaRecordingOptions } from './types.js';

// The companion hook, so one install gives you the camera and the recorder. Re-exported, not
// wrapped: tree shaking drops it if you never import it.
export { useMediaStream } from 'use-media-stream';
export type { UseMediaStreamProps, UseMediaStreamReturn } from 'use-media-stream';

export { useMediaRecording };
export default useMediaRecording;
