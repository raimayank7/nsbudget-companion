/* Show a code as a QR and as text, and read one with the camera or by pasting it. */
import encodeQR from 'qr';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

export function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const rows = encodeQR(text, 'raw', { ecc: 'low', border: 4 });
    let d = '';
    rows.forEach((row, y) => row.forEach((on, x) => {
      if (on) d += `M${x} ${y}h1v1h-1z`;
    }));
    return { size: rows.length, path: d };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

export function CopyText({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => setDone(''), [text]);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setDone('Copied.');
    } catch {
      box.current?.select();
      setDone('Could not copy. The text is selected, so copy it yourself.');
    }
  };
  return (
    <div className="copy">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} ref={box} readOnly value={text} rows={3} data-code="out" />
      <button type="button" onClick={() => void copy()}>Copy code</button>
      <span role="status">{done}</span>
    </div>
  );
}

const CAMERA: Record<string, string> = {
  NotAllowedError: 'The camera is not allowed. Allow it in this site\'s settings, or paste the code below.',
  NotFoundError: 'No camera was found. Paste the code below.',
  NotReadableError: 'Another app may be using the camera. Close it and try again, or paste the code below.',
};

export function Camera({ onText }: { onText(text: string): void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState('');
  const send = useRef(onText);
  send.current = onText;
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    void (async () => {
      try {
        const { default: decodeQR } = await import('qr/decode.js');
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        let last = '';
        const look = (): void => {
          if (stopped) return;
          if (v.videoWidth) {
            const scale = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight));
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            try {
              const text = decodeQR(ctx.getImageData(0, 0, canvas.width, canvas.height));
              if (text && text !== last) {
                last = text;
                send.current(text);
              }
            } catch { /* no code in this picture yet */ }
          }
          timer = window.setTimeout(look, 120);
        };
        look();
      } catch (e) {
        if (!stopped) setProblem(CAMERA[(e as Error).name] ?? 'The camera did not start. Paste the code below.');
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return problem ? <p className="warn" role="alert">{problem}</p> : <video ref={video} className="camera" muted playsInline aria-label="Camera view" />;
}

export function PasteCode({ label, onText }: { label: string; onText(text: string): void }) {
  const [text, setText] = useState('');
  const id = useId();
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      onText(text);
    }}>
      <label htmlFor={id}>{label}</label>
      <textarea id={id} value={text} rows={3} autoComplete="off" autoCapitalize="off" spellCheck={false} data-code="in" onChange={(e) => setText(e.target.value)} />
      <button type="submit" disabled={!text.trim()}>Use this code</button>
    </form>
  );
}

/* The camera starts only after the person presses the button. */
export function ReadCode({ scan, paste, onText, problem }: { scan: string; paste: string; onText(text: string): void; problem: string }) {
  const [camera, setCamera] = useState(false);
  return (
    <div className="read">
      {camera ? <Camera onText={onText} /> : null}
      <button type="button" className={camera ? '' : 'main'} onClick={() => setCamera(!camera)}>{camera ? 'Stop camera' : scan}</button>
      <PasteCode label={paste} onText={onText} />
      <p role="alert" className={problem ? 'warn' : ''}>{problem}</p>
    </div>
  );
}
