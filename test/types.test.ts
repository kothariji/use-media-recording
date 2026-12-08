import { describe, expect, it } from 'vitest';
import { useMediaStream as fromStreamPackage } from 'use-media-stream';
import useMediaRecording, {
  captureFrame,
  getSupportedMimeType,
  useMediaRecording as named,
  useMediaStream,
  type RecordedMedia,
  type RecordingChunk,
  type RecordingStatus,
  type StopReason,
  type UseMediaRecordingOptions,
  type UseMediaRecordingReturn,
  type UseMediaStreamReturn,
} from '../src/index.js';

/**
 * Compile-time assertions, checked by `npm run typecheck`. Each `@ts-expect-error` fails the build
 * if the error it expects stops happening.
 */

// every option is optional
const _noOptions: UseMediaRecordingOptions = {};
// a preference list is accepted, including a readonly one
const _list: UseMediaRecordingOptions = { mimeType: ['video/webm', 'video/mp4'] as const };

// statuses and reasons are literal unions
const _status: RecordingStatus = 'paused';
// @ts-expect-error 'done' is not a status
const _badStatus: RecordingStatus = 'done';
const _reason: StopReason = 'max-duration';
// @ts-expect-error 'timeout' is not a stop reason
const _badReason: StopReason = 'timeout';

// the return value carries the unions through
const _returned: RecordingStatus = {} as UseMediaRecordingReturn['status'];
const _returnedReason: StopReason | null = {} as UseMediaRecordingReturn['stopReason'];

// error is Error | null, never unknown
const _error: UseMediaRecordingReturn['error'] = new Error('x');
// @ts-expect-error not a string
const _badError: UseMediaRecordingReturn['error'] = 'x';

// stop() resolves to the recording, typed
type Stopped = ReturnType<UseMediaRecordingReturn['stop']>;
const _stopped: Promise<RecordedMedia | null> = null as unknown as Stopped;

// callbacks are typed from the options
const _onStop: UseMediaRecordingOptions['onStop'] = (media, reason) => {
  const _size: number | undefined = media?.size;
  const _r: StopReason = reason;
};
const _onChunk = (chunk: RecordingChunk) => chunk.data satisfies Blob;

// the hook accepts exactly what useMediaStream gives it
const _accepts = (s: UseMediaStreamReturn['stream']) => useMediaRecording(s);

describe('public API', () => {
  it('exposes the hook as default and named exports', () => {
    expect(named).toBe(useMediaRecording);
  });

  it('re-exports useMediaStream from use-media-stream itself, not a copy', () => {
    expect(useMediaStream).toBe(fromStreamPackage);
  });

  it('exposes the utilities', () => {
    expect(typeof captureFrame).toBe('function');
    expect(typeof getSupportedMimeType).toBe('function');
  });
});
