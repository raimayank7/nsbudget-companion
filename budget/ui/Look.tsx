/* Choose your own logo, photo or icon for an account or category (owner, 19 Dec 2026). The picture is made small on this
   device and saved inside the account, so backups and Undo include it. */
import { Check, ImagePlus, RotateCcw, Search } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { readLook } from '../core/look';
import { RuleError, type AccountType } from '../core/model';
import { Mark } from './icons';
import { findIcons, SECTORS } from './lookIcons';
import { Busy, Problem, useJob } from './kit';
import { Sheet, shut } from './Sheet';

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d', { willReadFrequently: true })!];
};

/* A chosen picture, ready to place in the box: c from (0, 0), w by h; back is the colour behind it. fit and fill are zooms:
   1 shows the whole picture with a little space round it; fill covers the box. */
type Picture = { c: HTMLCanvasElement; w: number; h: number; back: string; fill: number; start: number };
type View = { zoom: number; x: number; y: number };
const MAX_ZOOM = (p: Picture): number => Math.max(10, p.fill * 3);
const IN = 0.8;   /* how much of the box a whole logo takes */
const scaleOf = (p: Picture, size: number, zoom: number): number => (size * IN * zoom) / Math.max(p.w, p.h);

function paint(g: CanvasRenderingContext2D, size: number, p: Picture, v: View): void {
  const k = scaleOf(p, size, v.zoom);
  g.fillStyle = p.back;
  g.fillRect(0, 0, size, size);
  g.imageSmoothingQuality = 'high';
  g.drawImage(p.c, size / 2 - v.x * k, size / 2 - v.y * k, p.w * k, p.h * k);
}

/* Reads a picture. A logo (see-through, or one plain colour round the edge) loses its empty border and starts whole; a photo
   starts by filling the box. */
export async function readPicture(file: File): Promise<Picture> {
  if (file.size > 25 * 1024 * 1024) throw new RuleError('This picture is larger than 25 MB. Choose a smaller one.');
  const url = URL.createObjectURL(file);
  try {
    const pic = new Image();
    pic.src = url;
    await pic.decode().catch(() => { throw new RuleError('This picture could not be read. Choose a PNG, JPEG, WebP or SVG picture.'); });
    const [pw, ph] = [pic.naturalWidth || 512, pic.naturalHeight || 512];
    const s = file.type === 'image/svg+xml' ? 1200 / Math.max(pw, ph) : Math.min(1, 1200 / Math.max(pw, ph));
    const [c, g] = canvas(pw * s, ph * s);
    g.drawImage(pic, 0, 0, c.width, c.height);
    const { data: d } = g.getImageData(0, 0, c.width, c.height);
    const at = (x: number, y: number): number => (y * c.width + x) * 4;
    const corners = [at(0, 0), at(c.width - 1, 0), at(0, c.height - 1), at(c.width - 1, c.height - 1)];
    const clear = corners.some((i) => d[i + 3]! < 128);
    const near = (i: number, j: number): boolean => Math.abs(d[i]! - d[j]!) + Math.abs(d[i + 1]! - d[j + 1]!) + Math.abs(d[i + 2]! - d[j + 2]!) < 48;
    const plain = clear || corners.every((i) => near(i, corners[0]!));
    let [left, top, right, bottom] = [c.width, c.height, -1, -1];
    let [light, seen] = [0, 0];
    if (plain) for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const i = at(x, y);
      if (d[i + 3]! < 40 || (!clear && near(i, corners[0]!))) continue;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
      seen++;
      if (d[i]! + d[i + 1]! + d[i + 2]! > 690) light++;
    }
    if (right < 0) [left, top, right, bottom] = [0, 0, c.width - 1, c.height - 1];
    const [w, h] = [right - left + 1, bottom - top + 1];
    /* a white logo would disappear on white, so it gets a dark background; a coloured background is kept */
    const back = plain && !clear ? `rgb(${d[0]} ${d[1]} ${d[2]})` : clear && seen > 0 && light / seen > 0.85 ? '#05302b' : '#fff';
    const [o, og] = canvas(w, h);
    og.drawImage(c, left, top, w, h, 0, 0, w, h);
    const fill = Math.max(w, h) / Math.min(w, h) / IN;
    return { c: o, w, h, back, fill, start: plain ? 1 : fill };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function finish(p: Picture, v: View): string {
  for (let size = 144; size > 40; size = Math.round(size * 0.8)) {
    const [o, g] = canvas(size, size);
    paint(g, size, p, v);
    const look = 'p:' + o.toDataURL('image/webp', 0.9);
    if (readLook(look)) return look;
  }
  throw new RuleError('This picture could not be used. Choose another one.');
}

/* Move and zoom the picture inside the square box. What the box shows is exactly what the account shows. */
function Place({ p, done, cancel }: { p: Picture; done: (look: string) => void; cancel: () => void }) {
  const box = useRef<HTMLCanvasElement>(null);
  const [v, setV] = useState<View>({ zoom: p.start, x: p.w / 2, y: p.h / 2 });
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const most = MAX_ZOOM(p);
  useEffect(() => {
    const c = box.current!;
    paint(c.getContext('2d')!, c.width, p, v);
  }, [p, v]);
  const keep = (n: View): View => ({ zoom: Math.min(most, Math.max(1, n.zoom)), x: Math.min(p.w, Math.max(0, n.x)), y: Math.min(p.h, Math.max(0, n.y)) });
  const move = (dx: number, dy: number, by = 1): void => setV((o) => {
    const k = scaleOf(p, box.current!.getBoundingClientRect().width, o.zoom);
    return keep({ zoom: o.zoom * by, x: o.x - dx / k, y: o.y - dy / k });
  });
  const leave = (e: PointerEvent<HTMLCanvasElement>): void => void fingers.current.delete(e.pointerId);
  return (
    <div className="look-place" data-look-place>
      <canvas ref={box} width={480} height={480} tabIndex={0} role="img" aria-label="Your picture in the box. Use the arrow keys to move it."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }} onPointerUp={leave} onPointerCancel={leave} onPointerMove={(e) => {
          const was = fingers.current.get(e.pointerId);
          if (!was) return;
          const now = { x: e.clientX, y: e.clientY };
          const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
          const far = (a: { x: number; y: number }): number => Math.hypot(a.x - other!.x, a.y - other!.y);
          const n = fingers.current.size;
          move((now.x - was.x) / n, (now.y - was.y) / n, other && far(was) > 5 ? far(now) / far(was) : 1);
          fingers.current.set(e.pointerId, now);
        }} onKeyDown={(e) => {
          const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
          if (!step) return;
          e.preventDefault();
          move(step[0]!, step[1]!);
        }} />
      <p className="help">Drag the picture to move it. Zoom in if you want only the symbol of a logo.</p>
      <label className="look-zoom"><span>Zoom</span><input type="range" min="0" max="100" data-look-zoom value={Math.round((Math.log(v.zoom) / Math.log(most)) * 100)}
        onChange={(e) => setV((o) => keep({ ...o, zoom: most ** (Number(e.target.value) / 100) }))} /></label>
      <div className="look-done"><button type="button" onClick={cancel}>Cancel</button><button type="button" className="main" data-look-use onClick={() => done(finish(p, v))}>Use this</button></div>
    </div>
  );
}

export function LookField({ name, from, type, value, set }: { name: string; from: string; type: AccountType; value: string | undefined; set: (look: string | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const job = useJob();
  const [picture, setPicture] = useState<Picture | null>(null);
  const [find, setFind] = useState('');
  const [sector, setSector] = useState('');
  const found = findIcons(find).filter(([n]) => find.trim() || !sector || n === sector);
  const now = readLook(value);
  const [colour, setColour] = useState(now && 'colour' in now ? now.colour : 1);
  const icon = now && 'icon' in now ? now.icon : '';
  const mark = <Mark name={name} from={from} type={type} look={value} />;
  return (
    <>
      <div className="look-row" data-look>
        {mark}
        <span className="text"><span>Logo or icon</span><small>{now ? 'Chosen by you' : 'Chosen from the name'}</small></span>
        <button type="button" data-look-open aria-haspopup="dialog" aria-label="Change the logo or icon" onClick={() => {
          setFind('');
          setSector('');
          setOpen(true);
        }}>Change</button>
      </div>
      {open ? (
        <Sheet title="Logo or icon" className="look-sheet" box={box} onClose={() => {
          setOpen(false);
          setPicture(null);
        }}>
          {picture ? <Place p={picture} cancel={() => setPicture(null)} done={(look) => {
            set(look);
            setPicture(null);
          }} /> : <>
          <div className="look-scroll">
          <div className="look-now">{mark}<strong>{name.trim() || 'Your choice'}</strong></div>
          <div className="look-picture">
            <button type="button" data-look-picture disabled={!!job.busy} onClick={() => pick.current?.click()}><ImagePlus size={18} aria-hidden="true" /> Use your own picture</button>
            {now ? <button type="button" data-look-reset onClick={() => set(undefined)}><RotateCcw size={17} aria-hidden="true" /> Choose from the name</button> : null}
            <input ref={pick} type="file" accept="image/*" hidden data-look-file onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void job.run('Preparing the picture…', async () => setPicture(await readPicture(file)));
            }} />
          </div>
          <p className="help">A logo or photo from this device. You can zoom and move it. It stays in your budget and its backups.</p>
          <Busy text={job.busy} /><Problem text={job.problem} />
          <h3 id="look-c">Icon colour</h3>
          <div className="look-colours" role="group" aria-labelledby="look-c">{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button key={n} type="button" aria-pressed={colour === n} aria-label={`Colour ${n}`} onClick={() => {
              setColour(n);
              if (icon) set(`i:${icon}:${n}`);
            }}><span className={'badge c' + n}><Check size={18} aria-hidden="true" /></span></button>))}</div>
          <div className="look-find"><Search size={18} aria-hidden="true" /><input type="search" data-look-find aria-label="Search icons" placeholder="Search icons, such as petrol or doodh" autoComplete="off" value={find}
            onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault();
            }} /></div>
          {find.trim() ? null : <div className="look-sectors scroll-x" role="group" aria-label="Sectors">{['', ...SECTORS.map(([n]) => n)].map((n) => (
            <button key={n} type="button" data-look-sector={n} aria-pressed={sector === n} onClick={() => setSector(n)}>{n || 'All'}</button>))}</div>}
          {found.map(([n, rows]) => (
            <section key={n} className="bare" data-look-group={n}><h3>{n}</h3>
              <div className="look-icons" role="group" aria-label={n}>{rows.map(([key, Icon, label]) => (
                <button key={key} type="button" data-look-icon={key} aria-pressed={icon === key} onClick={() => set(`i:${key}:${colour}`)}>
                  <span className={'badge c' + colour}><Icon size={20} aria-hidden="true" /></span><small>{label}</small></button>))}</div></section>))}
          {found.length ? null : <p role="status">No icon fits. Try another word, or use your own picture.</p>}
          </div>
          <div className="look-done"><button type="button" className="main" data-look-done onClick={() => shut(box.current)}>Done</button></div>
          </>}
        </Sheet>
      ) : null}
    </>
  );
}
