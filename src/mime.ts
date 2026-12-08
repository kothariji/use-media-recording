const VIDEO_MIME_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
] as const;

const AUDIO_MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'] as const;

/** The default preference list for a stream: video formats if it has a video track, audio otherwise. */
export const defaultMimeTypes = (stream?: MediaStream | null): readonly string[] =>
  stream && stream.getVideoTracks().length === 0 ? AUDIO_MIME_TYPES : VIDEO_MIME_TYPES;

/**
 * The first type in `candidates` this browser can record, or `undefined` if none (or no
 * `MediaRecorder` at all). With no candidates, checks the default video formats.
 */
export const getSupportedMimeType = (candidates: string | readonly string[] = VIDEO_MIME_TYPES): string | undefined => {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
  return (typeof candidates === 'string' ? [candidates] : candidates).find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
};

const EXTENSIONS: Record<string, string> = { 'x-matroska': 'mkv', mpeg: 'mp3', ogg: 'ogg' };

/** `video/webm;codecs=vp9` → `webm`. */
export const extensionFor = (mimeType: string): string => {
  const subtype = mimeType.split(';')[0]!.split('/')[1]?.trim() || 'webm';
  return EXTENSIONS[subtype] ?? subtype;
};
