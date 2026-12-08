export interface CaptureFrameOptions {
  /** Image type. Defaults to `image/jpeg`. */
  type?: string;
  /** 0–1, for lossy types. Defaults to 0.92. */
  quality?: number;
  /** Output width in pixels. Defaults to the video's own; height follows the aspect ratio. */
  width?: number;
}

/**
 * Grabs a still frame from a stream's video track as an image `Blob` — a proctoring snapshot, a
 * thumbnail, a profile photo. Works on any `MediaStream`, recording or not, and leaves it running.
 *
 * Unlike the hook, this rejects on failure: there is no state to put the error in.
 */
export const captureFrame = async (stream: MediaStream, options: CaptureFrameOptions = {}): Promise<Blob> => {
  const { type = 'image/jpeg', quality = 0.92 } = options;
  if (!stream.getVideoTracks().some((track) => track.readyState === 'live')) {
    throw new DOMException('The stream has no live video track to capture', 'InvalidStateError');
  }

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;

  try {
    // Wait for a decoded frame; play() alone can resolve before the first one exists.
    const loaded =
      video.readyState >= 2
        ? Promise.resolve()
        : new Promise((resolve) => video.addEventListener('loadeddata', resolve, { once: true }));
    await video.play();
    await loaded;

    const width = options.width ?? video.videoWidth;
    const height = Math.round(width * (video.videoHeight / video.videoWidth));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    if (!context) throw new DOMException('2D canvas is unavailable', 'NotSupportedError');
    context.drawImage(video, 0, 0, width, height);

    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new DOMException('Could not encode the frame', 'EncodingError'))),
        type,
        quality,
      ),
    );
  } finally {
    // Detach, or the element keeps a reference to the stream after we return.
    video.pause();
    video.srcObject = null;
  }
};
