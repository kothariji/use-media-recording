// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useMediaRecording, { type RecordingChunk, type UseMediaRecordingOptions } from '../src/index.js';

/* ------------------------------------------------------------------------------------------------
 * Fakes. The recorder follows the spec's ordering, which the hook depends on: stop() sets state to
 * inactive synchronously, then dataavailable and stop fire in a later task.
 * ---------------------------------------------------------------------------------------------- */

const makeTrack = (kind: 'audio' | 'video') => {
  const target = new EventTarget();
  const track = Object.assign(target, {
    kind,
    readyState: 'live' as 'live' | 'ended',
    /** test-only: end the way an unplugged device does — no stop() call */
    end: () => {
      track.readyState = 'ended';
      target.dispatchEvent(new Event('ended'));
    },
  });
  return track;
};
type FakeTrack = ReturnType<typeof makeTrack>;

const makeStream = (tracks: FakeTrack[] = [makeTrack('audio'), makeTrack('video')]) =>
  ({
    tracks,
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
    getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
  }) as unknown as MediaStream & { tracks: FakeTrack[] };

let supported: string[];
let recorders: FakeRecorder[];

class FakeRecorder extends EventTarget {
  static isTypeSupported = (type: string) => supported.includes(type);
  state: RecordingState = 'inactive';
  mimeType = '';
  timeslice: number | undefined;
  constructor(
    public stream: MediaStream,
    public options: MediaRecorderOptions = {},
  ) {
    super();
    recorders.push(this);
  }
  start(timeslice?: number) {
    this.timeslice = timeslice;
    this.state = 'recording';
    this.mimeType = this.options.mimeType ?? 'video/webm';
  }
  pause() {
    this.state = 'paused';
  }
  resume() {
    this.state = 'recording';
  }
  requestData() {
    this.emit(3);
  }
  stop() {
    this.state = 'inactive';
    void Promise.resolve().then(() => {
      this.emit(5);
      this.dispatchEvent(new Event('stop'));
    });
  }
  /** test-only: deliver a chunk of `size` bytes */
  emit(size: number) {
    this.dispatchEvent(Object.assign(new Event('dataavailable'), { data: new Blob(['x'.repeat(size)]) }));
  }
  /** test-only: the browser stopping on its own, e.g. when the stream goes inactive */
  browserStop() {
    this.stop();
  }
}

/** Lets the recorder's queued dataavailable/stop run. */
const flush = () => act(async () => {});
const latest = () => recorders[recorders.length - 1]!;

beforeEach(() => {
  supported = ['video/webm;codecs=vp9,opus', 'video/webm', 'audio/webm;codecs=opus', 'video/mp4'];
  recorders = [];
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:fake/${++n}`);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const mount = (stream: MediaStream | null = makeStream(), options: UseMediaRecordingOptions = {}) =>
  renderHook(({ s, o }) => useMediaRecording(s, o), { initialProps: { s: stream, o: options } });

/* ---------------------------------------------------------------------------------------------- */

describe('start', () => {
  it('records the stream with the best supported format', () => {
    const stream = makeStream();
    const onStart = vi.fn();
    const { result } = mount(stream, { videoBitsPerSecond: 2_500_000, onStart });

    let started = false;
    act(() => {
      started = result.current.start();
    });

    expect(started).toBe(true);
    expect(latest().stream).toBe(stream);
    expect(latest().options).toMatchObject({ mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 2_500_000 });
    expect(result.current.status).toBe('recording');
    expect(result.current.isRecording).toBe(true);
    expect(result.current.mimeType).toBe('video/webm;codecs=vp9,opus');
    expect(onStart).toHaveBeenCalledOnce();
  });

  it('picks an audio format for a stream with no video track', () => {
    const { result } = mount(makeStream([makeTrack('audio')]));
    act(() => void result.current.start());
    expect(latest().options.mimeType).toBe('audio/webm;codecs=opus');
  });

  it('takes the first supported type from a preference list', () => {
    const { result } = mount(makeStream(), { mimeType: ['video/x-unknown', 'video/mp4'] });
    act(() => void result.current.start());
    expect(result.current.mimeType).toBe('video/mp4');
  });

  it('lets the browser choose when none of the defaults are supported', () => {
    supported = [];
    const { result } = mount();
    act(() => void result.current.start());
    expect(latest().options.mimeType).toBeUndefined();
    expect(result.current.isRecording).toBe(true);
  });

  it('refuses a requested type the browser cannot record, rather than silently substituting', () => {
    const onError = vi.fn();
    const { result } = mount(makeStream(), { mimeType: 'video/x-unknown', onError });

    let started = true;
    act(() => {
      started = result.current.start();
    });

    expect(started).toBe(false);
    expect(recorders).toHaveLength(0);
    expect(result.current.error?.name).toBe('NotSupportedError');
    expect(onError).toHaveBeenCalledWith(result.current.error);
  });

  it('names every requested type when none can be recorded', () => {
    const { result } = mount(makeStream(), { mimeType: ['video/x-a', 'video/x-b'] });
    act(() => void result.current.start());
    expect(result.current.error?.message).toBe('This browser cannot record video/x-a, video/x-b');
  });

  it('falls back to the resolved type when the recorder does not report one', () => {
    vi.stubGlobal(
      'MediaRecorder',
      class extends FakeRecorder {
        start() {
          super.start();
          this.mimeType = '';
        }
      },
    );
    const { result } = mount();
    act(() => void result.current.start());
    expect(result.current.mimeType).toBe('video/webm;codecs=vp9,opus');
  });

  it('reports a missing stream', () => {
    const { result } = mount(null);
    act(() => void result.current.start());
    expect(result.current.error?.name).toBe('InvalidStateError');
    expect(result.current.status).toBe('idle');
  });

  it('reports a stream whose tracks have all ended', () => {
    const stream = makeStream();
    stream.tracks.forEach((t) => t.end());
    const { result } = mount(stream);
    act(() => void result.current.start());
    expect(result.current.error?.name).toBe('InvalidStateError');
  });

  it('does not start a second recorder while one is running', () => {
    const { result } = mount();
    act(() => void result.current.start());
    let again = true;
    act(() => {
      again = result.current.start();
    });
    expect(again).toBe(false);
    expect(recorders).toHaveLength(1);
  });

  it('reports a recorder that throws on construction or start', () => {
    const { result } = mount();
    vi.stubGlobal(
      'MediaRecorder',
      class extends FakeRecorder {
        constructor(s: MediaStream) {
          super(s);
          throw new DOMException('bad options', 'NotSupportedError');
        }
      },
    );
    act(() => void result.current.start());
    expect(result.current.error?.message).toBe('bad options');

    vi.stubGlobal(
      'MediaRecorder',
      class extends FakeRecorder {
        start() {
          throw 'not an Error';
        }
      },
    );
    act(() => void result.current.start());
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe('not an Error');
    expect(result.current.status).toBe('idle');
  });
});

describe('stop', () => {
  it('resolves with the whole recording once the final chunk is in', async () => {
    const onStop = vi.fn();
    const { result } = mount(makeStream(), { timeslice: 1000, onStop });
    act(() => void result.current.start());
    act(() => latest().emit(10));

    let media: Awaited<ReturnType<typeof result.current.stop>> = null;
    await act(async () => {
      media = await result.current.stop();
    });

    expect(media).not.toBeNull();
    expect(media!.size).toBe(15); // 10 + the 5-byte final chunk
    expect(media!.blob.size).toBe(15);
    expect(media!.blob.type).toBe('video/webm;codecs=vp9,opus');
    expect(result.current.recording).toBe(media);
    expect(result.current.recordingUrl).toBe('blob:fake/1');
    expect(result.current.status).toBe('stopped');
    expect(result.current.stopReason).toBe('manual');
    expect(onStop).toHaveBeenCalledWith(media, 'manual');
  });

  it('shows stopping until the final chunk lands', async () => {
    const { result } = mount();
    act(() => void result.current.start());
    act(() => void result.current.stop());
    expect(result.current.status).toBe('stopping');
    await flush();
    expect(result.current.status).toBe('stopped');
  });

  it('resolves to null when nothing is recording', async () => {
    const { result } = mount();
    expect(await result.current.stop()).toBeNull();
  });

  it('resolves every caller when stop is called twice', async () => {
    const { result } = mount();
    act(() => void result.current.start());
    let a: unknown, b: unknown;
    await act(async () => {
      [a, b] = await Promise.all([result.current.stop(), result.current.stop()]);
    });
    expect(a).not.toBeNull();
    expect(a).toBe(b);
  });
});

describe('chunks', () => {
  it('delivers numbered chunks as they arrive, flagging the last', async () => {
    const chunks: RecordingChunk[] = [];
    const { result } = mount(makeStream(), { timeslice: 500, onChunk: (c) => chunks.push(c) });
    act(() => void result.current.start());
    expect(latest().timeslice).toBe(500);

    act(() => latest().emit(4));
    act(() => latest().emit(6));
    expect(result.current.size).toBe(10);
    expect(result.current.chunkCount).toBe(2);

    await act(async () => void (await result.current.stop()));

    expect(chunks.map((c) => [c.index, c.data.size, c.isFinal])).toEqual([
      [0, 4, false],
      [1, 6, false],
      [2, 5, true],
    ]);
  });

  it('skips empty chunks, but still delivers an empty final one', async () => {
    const onChunk = vi.fn();
    const { result } = mount(makeStream(), { onChunk });
    act(() => void result.current.start());
    act(() => latest().emit(0));
    expect(onChunk).not.toHaveBeenCalled();

    latest().emit = function (this: FakeRecorder) {
      this.dispatchEvent(Object.assign(new Event('dataavailable'), { data: new Blob([]) }));
    };
    await act(async () => void (await result.current.stop()));
    expect(onChunk).toHaveBeenCalledWith(expect.objectContaining({ isFinal: true, index: 0 }));
  });

  it('flushes buffered data on requestData()', () => {
    const onChunk = vi.fn();
    const { result } = mount(makeStream(), { onChunk });
    act(() => result.current.requestData()); // nothing recording: no-op
    act(() => void result.current.start());
    act(() => result.current.requestData());
    expect(onChunk).toHaveBeenCalledWith(expect.objectContaining({ index: 0, isFinal: false }));
  });

  it('keeps nothing in memory when retainChunks is false', async () => {
    const onStop = vi.fn();
    const onChunk = vi.fn();
    const { result } = mount(makeStream(), { retainChunks: false, timeslice: 100, onChunk, onStop });
    act(() => void result.current.start());
    act(() => latest().emit(10));

    let media: unknown = 'unset';
    await act(async () => {
      media = await result.current.stop();
    });

    expect(media).toBeNull();
    expect(result.current.recording).toBeNull();
    expect(result.current.recordingUrl).toBeNull();
    expect(result.current.size).toBe(15);
    expect(onChunk).toHaveBeenCalledTimes(2);
    expect(onStop).toHaveBeenCalledWith(null, 'manual');
  });

  it('calls the latest onChunk without the handlers changing identity', () => {
    const first = vi.fn();
    const second = vi.fn();
    const stream = makeStream();
    const { result, rerender } = mount(stream, { onChunk: first });
    const { start } = result.current;
    act(() => void result.current.start());

    rerender({ s: stream, o: { onChunk: second } });
    act(() => latest().emit(1));

    expect(result.current.start).toBe(start);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});

describe('pause and resume', () => {
  it('excludes paused time from duration', () => {
    vi.useFakeTimers();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const { result } = mount(makeStream(), { onPause, onResume });

    act(() => void result.current.start());
    act(() => void vi.advanceTimersByTime(3000));
    expect(result.current.duration).toBe(3000);

    act(() => result.current.pause());
    expect(result.current.status).toBe('paused');
    expect(result.current.isPaused).toBe(true);
    act(() => void vi.advanceTimersByTime(10_000));
    expect(result.current.duration).toBe(3000);

    act(() => result.current.resume());
    expect(result.current.status).toBe('recording');
    act(() => void vi.advanceTimersByTime(2000));
    expect(result.current.duration).toBe(5000);

    expect(onPause).toHaveBeenCalledOnce();
    expect(onResume).toHaveBeenCalledOnce();
  });

  it('ignores pause and resume in the wrong state', () => {
    const onPause = vi.fn();
    const onResume = vi.fn();
    const { result } = mount(makeStream(), { onPause, onResume });
    act(() => result.current.pause());
    act(() => void result.current.start());
    act(() => result.current.resume());
    expect(onPause).not.toHaveBeenCalled();
    expect(onResume).not.toHaveBeenCalled();
    expect(result.current.status).toBe('recording');
  });
});

describe('limits', () => {
  it('stops at maxDuration, not counting paused time', async () => {
    vi.useFakeTimers();
    const onStop = vi.fn();
    const { result } = mount(makeStream(), { maxDuration: 5000, onStop });

    act(() => void result.current.start());
    act(() => void vi.advanceTimersByTime(3000));
    act(() => result.current.pause());
    act(() => void vi.advanceTimersByTime(60_000));
    act(() => result.current.resume());
    act(() => void vi.advanceTimersByTime(1999));
    expect(result.current.isRecording).toBe(true);

    act(() => void vi.advanceTimersByTime(1));
    await flush();
    expect(result.current.stopReason).toBe('max-duration');
    expect(result.current.recording?.duration).toBe(5000);
    expect(onStop).toHaveBeenCalledWith(expect.anything(), 'max-duration');
  });

  it('stops at maxSize, chunking every second by default so size is known', async () => {
    const { result } = mount(makeStream(), { maxSize: 20 });
    act(() => void result.current.start());
    expect(latest().timeslice).toBe(1000);

    act(() => latest().emit(12));
    expect(result.current.isRecording).toBe(true);
    act(() => latest().emit(12));
    await flush();

    expect(result.current.stopReason).toBe('max-size');
  });
});

describe('ending without stop()', () => {
  it('stops when a track ends on its own', async () => {
    const stream = makeStream();
    const onStop = vi.fn();
    const { result } = mount(stream, { onStop });
    act(() => void result.current.start());

    act(() => stream.tracks[1]!.end());
    await flush();

    expect(result.current.stopReason).toBe('stream-ended');
    expect(onStop).toHaveBeenCalledWith(expect.objectContaining({ size: 5 }), 'stream-ended');
  });

  it('reports a stop the browser made by itself as stream-ended', async () => {
    const { result } = mount();
    act(() => void result.current.start());
    act(() => latest().browserStop());
    await flush();
    expect(result.current.status).toBe('stopped');
    expect(result.current.stopReason).toBe('stream-ended');
  });

  it('stops when a different stream is passed in', async () => {
    const { result, rerender } = mount();
    act(() => void result.current.start());
    rerender({ s: makeStream(), o: {} });
    await flush();
    expect(result.current.stopReason).toBe('stream-changed');
  });

  it('stops when the stream goes away', async () => {
    const { result, rerender } = mount();
    act(() => void result.current.start());
    rerender({ s: null, o: {} });
    await flush();
    expect(result.current.stopReason).toBe('stream-changed');
  });

  it('surfaces a recorder error and stops', async () => {
    const onError = vi.fn();
    const onStop = vi.fn();
    const { result } = mount(makeStream(), { onError, onStop });
    act(() => void result.current.start());

    const cause = new DOMException('encoder died', 'UnknownError');
    act(() => void latest().dispatchEvent(Object.assign(new Event('error'), { error: cause })));
    await flush();

    expect(result.current.error).toBe(cause);
    expect(onError).toHaveBeenCalledWith(cause);
    expect(onStop).toHaveBeenCalledWith(expect.anything(), 'error');
  });

  it('supplies an error when the event carries none', async () => {
    const { result } = mount();
    act(() => void result.current.start());
    act(() => void latest().dispatchEvent(new Event('error')));
    await flush();
    expect(result.current.error?.name).toBe('UnknownError');
  });
});

describe('unmount', () => {
  it('stops the recorder and still delivers the final chunk and onStop', async () => {
    const onChunk = vi.fn();
    const onStop = vi.fn();
    const { result, unmount } = mount(makeStream(), { onChunk, onStop });
    act(() => void result.current.start());
    const recorder = latest();

    unmount();
    expect(recorder.state).toBe('inactive');
    await Promise.resolve();
    await Promise.resolve();

    expect(onChunk).toHaveBeenCalledWith(expect.objectContaining({ isFinal: true }));
    expect(onStop).toHaveBeenCalledWith(expect.objectContaining({ size: 5 }), 'unmount');
    // no URL is created that nothing would ever revoke
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('still calls onError for an error raised after unmount', async () => {
    const onError = vi.fn();
    const { result, unmount } = mount(makeStream(), { onError });
    act(() => void result.current.start());
    const recorder = latest();
    unmount();
    recorder.dispatchEvent(new Event('error'));
    expect(onError).toHaveBeenCalledOnce();
  });

  it('revokes the recording URL', async () => {
    const { result, unmount } = mount();
    act(() => void result.current.start());
    await act(async () => void (await result.current.stop()));
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake/1');
  });
});

describe('after a recording', () => {
  it('releases the previous URL when recording again', async () => {
    const { result } = mount();
    act(() => void result.current.start());
    await act(async () => void (await result.current.stop()));
    act(() => void result.current.start());

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake/1');
    expect(result.current.recording).toBeNull();
    expect(result.current.status).toBe('recording');
  });

  it('reset() discards the recording, but not while recording', async () => {
    const { result } = mount();
    act(() => void result.current.start());
    act(() => result.current.reset());
    expect(result.current.status).toBe('recording');

    await act(async () => void (await result.current.stop()));
    act(() => result.current.reset());

    expect(result.current.status).toBe('idle');
    expect(result.current.recording).toBeNull();
    expect(result.current.recordingUrl).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake/1');
  });

  it('download() saves the recording with a sensible name', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { result } = mount(makeStream(), { mimeType: 'video/mp4' });

    expect(result.current.download()).toBe(false);
    act(() => void result.current.start());
    await act(async () => void (await result.current.stop()));

    expect(result.current.download('exam.mp4')).toBe(true);
    expect(click.mock.contexts[0]).toMatchObject({ download: 'exam.mp4', href: 'blob:fake/1' });

    result.current.download();
    expect((click.mock.contexts[1] as HTMLAnchorElement).download).toMatch(/^recording-.*\.mp4$/);
    expect(document.querySelector('a')).toBeNull();
  });
});

describe('unsupported browsers', () => {
  it('reports isSupported false and refuses to start', () => {
    vi.stubGlobal('MediaRecorder', undefined);
    const { result } = mount();
    expect(result.current.isSupported).toBe(false);
    act(() => void result.current.start());
    expect(result.current.error?.name).toBe('NotSupportedError');
  });
});
