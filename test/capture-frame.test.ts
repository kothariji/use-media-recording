// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureFrame } from '../src/index.js';

const stream = (videoState: 'live' | 'ended' | null = 'live') =>
  ({ getVideoTracks: () => (videoState ? [{ readyState: videoState }] : []) }) as unknown as MediaStream;

let drawImage: ReturnType<typeof vi.fn>;
let toBlob: ReturnType<typeof vi.fn>;
let videos: HTMLVideoElement[];
/** What the next video element reports as its readyState: 4 has a frame, 0 has none yet. */
let initialReadyState: number;

beforeEach(() => {
  videos = [];
  initialReadyState = 4;
  drawImage = vi.fn();
  toBlob = vi.fn((cb: BlobCallback, type: string) => cb(new Blob(['img'], { type })));

  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    const el = create(tag);
    if (tag === 'video') {
      const video = el as HTMLVideoElement;
      Object.defineProperties(video, {
        videoWidth: { value: 1280 },
        videoHeight: { value: 720 },
        readyState: { value: initialReadyState },
        // happy-dom only accepts its own MediaStream class here
        srcObject: { value: null, writable: true },
      });
      video.play = vi.fn(async () => {});
      videos.push(video);
    }
    if (tag === 'canvas') {
      const canvas = el as HTMLCanvasElement;
      canvas.getContext = vi.fn(() => ({ drawImage })) as never;
      canvas.toBlob = toBlob as never;
    }
    return el;
  }) as typeof document.createElement);
});

afterEach(() => vi.restoreAllMocks());

describe('captureFrame', () => {
  it('draws the current frame at the video size and encodes it', async () => {
    const blob = await captureFrame(stream());

    expect(blob.type).toBe('image/jpeg');
    expect(drawImage).toHaveBeenCalledWith(videos[0], 0, 0, 1280, 720);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.92);
  });

  it('scales to a requested width, keeping the aspect ratio', async () => {
    await captureFrame(stream(), { width: 320, type: 'image/png', quality: 0.5 });
    expect(drawImage).toHaveBeenCalledWith(videos[0], 0, 0, 320, 180);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png', 0.5);
  });

  it('waits for a decoded frame before drawing', async () => {
    initialReadyState = 0;
    const pending = captureFrame(stream());
    await Promise.resolve();
    expect(drawImage).not.toHaveBeenCalled();
    videos[0]!.dispatchEvent(new Event('loadeddata'));
    await pending;
    expect(drawImage).toHaveBeenCalled();
  });

  it('detaches the stream from its video element afterwards', async () => {
    await captureFrame(stream());
    expect(videos[0]!.srcObject).toBeNull();
  });

  it.each([
    ['no video track', null],
    ['an ended video track', 'ended'],
  ] as const)('rejects a stream with %s', async (_, state) => {
    await expect(captureFrame(stream(state))).rejects.toMatchObject({ name: 'InvalidStateError' });
  });

  it('rejects when there is no 2D canvas', async () => {
    const create = vi.mocked(document.createElement);
    const base = create.getMockImplementation()!;
    create.mockImplementation(((tag: string) => {
      const el = base(tag);
      if (tag === 'canvas') (el as HTMLCanvasElement).getContext = vi.fn(() => null) as never;
      return el;
    }) as typeof document.createElement);

    await expect(captureFrame(stream())).rejects.toMatchObject({ name: 'NotSupportedError' });
  });

  it('rejects when the frame cannot be encoded', async () => {
    toBlob.mockImplementation((cb: BlobCallback) => cb(null));
    await expect(captureFrame(stream())).rejects.toMatchObject({ name: 'EncodingError' });
  });
});
