// No `@vitest-environment` on purpose: this runs in plain Node, the way a server render does.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import useMediaRecording, { useMediaStream } from '../src/index.js';

const Probe = () => {
  const media = useMediaStream();
  const recorder = useMediaRecording(media.stream);
  return createElement('div', null, `${recorder.isSupported}:${recorder.status}`);
};

describe('server rendering', () => {
  it('renders without MediaRecorder, navigator or URL.createObjectURL', () => {
    expect(typeof MediaRecorder).toBe('undefined');
    expect(renderToString(createElement(Probe))).toBe('<div>false:idle</div>');
  });
});
