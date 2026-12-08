import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultMimeTypes, extensionFor, getSupportedMimeType } from '../src/mime.js';

afterEach(() => vi.unstubAllGlobals());

const stubSupport = (...types: string[]) =>
  vi.stubGlobal('MediaRecorder', { isTypeSupported: (t: string) => types.includes(t) });

describe('getSupportedMimeType', () => {
  it('returns the first supported candidate', () => {
    stubSupport('video/mp4', 'video/webm');
    expect(getSupportedMimeType(['video/x-nope', 'video/webm', 'video/mp4'])).toBe('video/webm');
  });

  it('accepts a single type', () => {
    stubSupport('video/mp4');
    expect(getSupportedMimeType('video/mp4')).toBe('video/mp4');
    expect(getSupportedMimeType('video/webm')).toBeUndefined();
  });

  it('checks the default video formats when given nothing', () => {
    stubSupport('video/mp4');
    expect(getSupportedMimeType()).toBe('video/mp4');
  });

  it('returns undefined without MediaRecorder, as on a server', () => {
    vi.stubGlobal('MediaRecorder', undefined);
    expect(getSupportedMimeType('video/webm')).toBeUndefined();
    vi.stubGlobal('MediaRecorder', {});
    expect(getSupportedMimeType('video/webm')).toBeUndefined();
  });
});

describe('defaultMimeTypes', () => {
  const stream = (kinds: string[]) =>
    ({ getVideoTracks: () => kinds.filter((k) => k === 'video') }) as unknown as MediaStream;

  it('prefers video formats, with an MP4 fallback for Safari', () => {
    const types = defaultMimeTypes(stream(['audio', 'video']));
    expect(types[0]).toMatch(/^video\/webm/);
    expect(types).toContain('video/mp4');
  });

  it('uses audio formats for an audio-only stream', () => {
    expect(defaultMimeTypes(stream(['audio'])).every((t) => t.startsWith('audio/'))).toBe(true);
  });

  it('assumes video when there is no stream to inspect', () => {
    expect(defaultMimeTypes(null)[0]).toMatch(/^video\//);
  });
});

describe('extensionFor', () => {
  it.each([
    ['video/webm;codecs=vp9,opus', 'webm'],
    ['video/mp4', 'mp4'],
    ['audio/ogg;codecs=opus', 'ogg'],
    ['video/x-matroska;codecs=avc1', 'mkv'],
    ['audio/mpeg', 'mp3'],
    ['', 'webm'],
  ])('%s → %s', (mime, ext) => expect(extensionFor(mime)).toBe(ext));
});
