import { useCallback, useEffect, useRef, useState } from 'react';
import {
  captureFrame,
  getSupportedMimeType,
  useMediaRecording,
  useMediaStream,
  type UseMediaRecordingOptions,
} from 'use-media-recording';
import './playground.css';

// Rendered with `client:only` because both hooks need browser APIs.

type LogFn = (msg: string) => void;

const CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
];

const errText = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : e ? String(e) : '—');
const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
/** Empty input means "not set". */
const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

function Row({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="pg-row">
      <span className="pg-k">{label}</span>
      <span className={`pg-v ${value === true ? 'pg-ok' : ''} ${value === false ? 'pg-bad' : ''}`}>
        {value === undefined || value === null || value === '' ? '—' : String(value)}
      </span>
    </div>
  );
}

function Panel({ log }: { log: LogFn }) {
  const camera = useMediaStream();

  // Options are edited as strings, and applied on the next start().
  const [mimeType, setMimeType] = useState('');
  const [timeslice, setTimeslice] = useState('2000');
  const [maxDuration, setMaxDuration] = useState('');
  const [maxSize, setMaxSize] = useState('');
  const [retainChunks, setRetainChunks] = useState(true);
  const [snapshots, setSnapshots] = useState<string[]>([]);

  const options: UseMediaRecordingOptions = {
    mimeType: mimeType || undefined,
    timeslice: num(timeslice),
    maxDuration: num(maxDuration) === undefined ? undefined : num(maxDuration)! * 1000,
    maxSize: num(maxSize) === undefined ? undefined : num(maxSize)! * 1024,
    retainChunks,
    onStart: () => log('onStart'),
    onPause: () => log('onPause'),
    onResume: () => log('onResume'),
    onChunk: (c) => log(`onChunk #${c.index}  ${kb(c.data.size)}  at ${clock(c.duration)}${c.isFinal ? '  (final)' : ''}`),
    onStop: (media, reason) => log(`onStop  reason=${reason}  ${media ? kb(media.size) : 'not retained'}`),
    onError: (e) => log(`onError  ${errText(e)}`),
  };
  const rec = useMediaRecording(camera.stream, options);

  const preview = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (preview.current) preview.current.srcObject = camera.stream;
  }, [camera.stream]);

  // Revoke snapshot URLs when the panel goes away.
  const snapshotsRef = useRef(snapshots);
  snapshotsRef.current = snapshots;
  useEffect(() => () => snapshotsRef.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const run = (name: string, fn: () => unknown) => {
    log(`call: ${name}()`);
    Promise.resolve(fn()).then(
      (r) => r !== undefined && log(`  ↳ ${r === null ? 'null' : typeof r === 'object' ? JSON.stringify({ size: (r as { size?: number }).size }) : String(r)}`),
      (e) => log(`  ↳ rejected ${errText(e)}`),
    );
  };

  const snap = async () => {
    if (!camera.stream) return;
    try {
      const blob = await captureFrame(camera.stream, { width: 320 });
      setSnapshots((s) => [URL.createObjectURL(blob), ...s].slice(0, 6));
      log(`captureFrame → ${kb(blob.size)}`);
    } catch (e) {
      log(`captureFrame rejected ${errText(e)}`);
    }
  };

  const active = rec.status === 'recording' || rec.status === 'paused' || rec.status === 'stopping';

  return (
    <div className="pg-layout">
      <div className="pg-stage">
        <div className="pg-videowrap">
          <video ref={preview} autoPlay playsInline muted className="pg-video" />
          {!camera.stream && <span className="pg-videonote">camera off — press camera.start()</span>}
          {active && (
            <span className="pg-rec">
              {rec.isPaused ? '❚❚' : '●'} {clock(rec.duration)}
            </span>
          )}
        </div>

        <div className="pg-btns">
          <button className="pg-primary" onClick={() => run('camera.start', camera.start)}>camera.start()</button>
          <button className="pg-danger" onClick={() => run('camera.stop', camera.stop)}>camera.stop()</button>
          <span className="pg-sep" />
          <button className="pg-primary" disabled={active || !camera.stream} onClick={() => run('start', rec.start)}>start()</button>
          <button disabled={rec.status !== 'recording'} onClick={() => run('pause', rec.pause)}>pause()</button>
          <button disabled={rec.status !== 'paused'} onClick={() => run('resume', rec.resume)}>resume()</button>
          <button className="pg-danger" disabled={!active} onClick={() => run('stop', rec.stop)}>stop()</button>
          <button disabled={!active} onClick={() => run('requestData', rec.requestData)}>requestData()</button>
          <span className="pg-sep" />
          <button disabled={!rec.recording} onClick={() => run('download', () => rec.download())}>download()</button>
          <button disabled={active} onClick={() => run('reset', rec.reset)}>reset()</button>
          <button disabled={!camera.stream} onClick={snap}>captureFrame()</button>
        </div>

        <div className="pg-tabpanel">
          <div className="pg-inline">
            <label>
              mimeType
              <select value={mimeType} onChange={(e) => setMimeType(e.target.value)}>
                <option value="">default</option>
                {CANDIDATES.map((t) => (
                  <option key={t} value={t} disabled={!getSupportedMimeType(t)}>
                    {t}
                    {getSupportedMimeType(t) ? '' : ' (unsupported)'}
                  </option>
                ))}
              </select>
            </label>
            <label>timeslice (ms)<input value={timeslice} onChange={(e) => setTimeslice(e.target.value)} placeholder="none" /></label>
            <label>maxDuration (s)<input value={maxDuration} onChange={(e) => setMaxDuration(e.target.value)} placeholder="none" /></label>
            <label>maxSize (KB)<input value={maxSize} onChange={(e) => setMaxSize(e.target.value)} placeholder="none" /></label>
            <label className="pg-check">
              <input type="checkbox" checked={retainChunks} onChange={(e) => setRetainChunks(e.target.checked)} />
              retainChunks
            </label>
          </div>
          <p className="pg-hint">Options apply on the next start(). Callbacks are read live.</p>
        </div>

        {rec.recordingUrl && (
          <div className="pg-playback">
            <h3>recordingUrl</h3>
            <video src={rec.recordingUrl} controls playsInline className="pg-video" />
          </div>
        )}

        {snapshots.length > 0 && (
          <div className="pg-snaps">
            {snapshots.map((u) => (
              <img key={u} src={u} alt="captured frame" />
            ))}
          </div>
        )}
      </div>

      <aside className="pg-state">
        <h2>useMediaRecording</h2>
        <Row label="isSupported" value={rec.isSupported} />
        <Row label="status" value={rec.status} />
        <Row label="duration" value={clock(rec.duration)} />
        <Row label="size" value={kb(rec.size)} />
        <Row label="chunkCount" value={rec.chunkCount} />
        <Row label="mimeType" value={rec.mimeType} />
        <Row label="recording" value={rec.recording ? `${kb(rec.recording.size)}, ${clock(rec.recording.duration)}` : null} />
        <Row label="stopReason" value={rec.stopReason} />
        <Row label="error" value={errText(rec.error)} />
        <h3>useMediaStream</h3>
        <Row label="isStreaming" value={camera.isStreaming} />
        <Row label="stream" value={camera.stream ? `${camera.stream.getTracks().length} tracks` : null} />
        <Row label="error" value={errText(camera.error)} />
      </aside>
    </div>
  );
}

export default function Playground() {
  const [mounted, setMounted] = useState(true);
  const [lines, setLines] = useState<string[]>([]);

  const log = useCallback((msg: string) => {
    const t = new Date().toLocaleTimeString('en-GB', { hour12: false });
    setLines((l) => [`${t}  ${msg}`, ...l].slice(0, 300));
  }, []);

  return (
    <div className="pg">
      <div className="pg-bar">
        <p className="pg-hint">Runs in your browser against the real hooks. Nothing is uploaded.</p>
        <div className="pg-btns">
          <button
            className={mounted ? 'pg-danger' : 'pg-primary'}
            onClick={() => {
              log(mounted ? '— UNMOUNT —' : '— MOUNT —');
              setMounted(!mounted);
            }}
          >
            {mounted ? 'Unmount' : 'Mount'}
          </button>
          <button onClick={() => setLines([])}>clear log</button>
        </div>
      </div>

      {mounted ? (
        <Panel log={log} />
      ) : (
        <p className="pg-unmounted">
          Unmounted. The recorder stopped on its own — check the log for the final chunk and onStop.
        </p>
      )}

      <details className="pg-logbox" open>
        <summary>Log</summary>
        <pre>{lines.join('\n') || 'nothing yet'}</pre>
      </details>
    </div>
  );
}
