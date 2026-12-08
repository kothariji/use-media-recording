/** Where the recorder is in its lifecycle. `stopping` covers the gap until the final chunk lands. */
export type RecordingStatus = 'idle' | 'recording' | 'paused' | 'stopping' | 'stopped';

/** Why a recording ended. Anything but `manual` means it ended without your `stop()`. */
export type StopReason =
  /** `stop()` was called. */
  | 'manual'
  /** `maxDuration` was reached. */
  | 'max-duration'
  /** `maxSize` was reached. */
  | 'max-size'
  /** A track ended on its own (device unplugged, permission revoked) or the browser stopped the recorder. */
  | 'stream-ended'
  /** A different stream, or none, was passed while recording. */
  | 'stream-changed'
  /** The component unmounted while recording. */
  | 'unmount'
  /** The recorder raised an error; see `error`. */
  | 'error';

/** One piece of a recording, delivered while it is still running when `timeslice` is set. */
export interface RecordingChunk {
  /** The encoded media. Chunks concatenated in `index` order form a playable file. */
  data: Blob;
  /** Zero-based position of this chunk in the recording. */
  index: number;
  /** Milliseconds recorded when this chunk was emitted, excluding paused time. */
  duration: number;
  /** `true` for the last chunk of the recording. */
  isFinal: boolean;
}

/** The finished recording. */
export interface RecordedMedia {
  blob: Blob;
  mimeType: string;
  /** Milliseconds recorded, excluding paused time. */
  duration: number;
  /** Bytes. */
  size: number;
}

export interface UseMediaRecordingOptions {
  /**
   * Container and codecs, or a list in order of preference; the first one the browser supports
   * wins. Defaults to WebM (VP9, then VP8) with an MP4 fallback for Safari, or the audio
   * equivalents for a stream with no video track.
   */
  mimeType?: string | readonly string[];
  audioBitsPerSecond?: number;
  videoBitsPerSecond?: number;
  /** Total bitrate, used for whichever of audio and video has no bitrate of its own. */
  bitsPerSecond?: number;
  /**
   * Emit a chunk every this many milliseconds instead of one at the end. Set it to upload as you
   * record. Defaults to 1000 when `maxSize` is set, since size is only known as chunks arrive.
   */
  timeslice?: number;
  /** Stop automatically after this many milliseconds of recording. Paused time does not count. */
  maxDuration?: number;
  /** Stop automatically once this many bytes have been recorded. Checked as each chunk arrives. */
  maxSize?: number;
  /**
   * Keep chunks in memory to build `recording` at the end. Defaults to `true`. Set `false` for
   * long sessions you upload through `onChunk`, so a two-hour recording is not held in memory.
   */
  retainChunks?: boolean;
  onStart?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  /** Called for every chunk, including the final one, and still called after unmount. */
  onChunk?: (chunk: RecordingChunk) => void;
  /** Called once per recording, whatever ended it. `media` is `null` when `retainChunks` is `false`. */
  onStop?: (media: RecordedMedia | null, reason: StopReason) => void;
  onError?: (error: Error) => void;
}
