/* Helper videos on iPhone, iPad and Safari (owner 10 Dec 2026: "smooth animation … iPhone, iOS … their UI/UX expectations").
   Safari cannot show the see-through VP9 WebM clips, so each clip also exists as a plain H.264 MP4 twice as tall: the picture on
   top, its see-through mask (white = solid) below (scripts/make_stack.py). WebGL puts the two halves back together.
   WebKit draws a canvas or video inside an SVG foreignObject in the wrong place and at the wrong size, so the canvas lives just
   above the helper's SVG and follows the shown clip's foreignObject box every frame; the <video> itself stays inside the foreignObject (nearly
   invisible) so the motion engine (artPose.ts) plays, pauses and fades it exactly as it does the WebM clips. */

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
/* the picture was stored already multiplied by its mask, so the result is premultiplied, as WebGL expects by default. Video
   compression leaves a faint grey haze where the mask should be black: values under 6% count as see-through */
const FRAG = 'precision mediump float;uniform sampler2D t;varying vec2 v;void main(){vec3 c=texture2D(t,vec2(v.x,v.y*.5)).rgb;float m=texture2D(t,vec2(v.x,v.y*.5+.5)).r;float a=clamp((m-.06)/.88,0.,1.);gl_FragColor=vec4(min(c*(a/max(m,.06)),vec3(a)),a);}';

/* the clip of a foreignObject, and the foreignObject of a clip: on Safari the <video> is moved out of the foreignObject (below) */
type Linked = HTMLVideoElement & { __fo?: Element };
type Box = Element & { __video?: HTMLVideoElement };
export const clipVideo = (fo: Element | null | undefined): HTMLVideoElement | null => fo ? (fo as Box).__video ?? fo.querySelector('video') : null;
export const clipBox = (v: Element): Element | null => (v as Linked).__fo ?? v.parentElement;

/* one canvas and one WebGL context per helper (Safari allows only a few contexts on a page): it shows whichever clip the motion
   engine has faded in most */
type Owner = SVGSVGElement & { __stack?: Stack };

class Stack {
  private canvas = document.createElement('canvas');
  private gl: WebGLRenderingContext | null;
  private raf = 0;
  private drawn = -1;
  private last: HTMLVideoElement | null = null;
  readonly clips = new Set<SVGForeignObjectElement>();
  constructor(private svg: Owner, private host: HTMLElement) {
    svg.__stack = this;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const c = this.canvas;
    c.width = 320; c.height = 320;
    c.setAttribute('aria-hidden', 'true');
    c.dataset.stack = '1';
    Object.assign(c.style, { position: 'absolute', left: '0', top: '0', width: '0', height: '0', opacity: '0', pointerEvents: 'none' });
    host.appendChild(c);
    this.gl = c.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (this.gl) this.setup(this.gl);
    this.raf = requestAnimationFrame(this.tick);
  }

  private setup(gl: WebGLRenderingContext): void {
    const sh = (type: number, src: string): WebGLShader => { const x = gl.createShader(type)!; gl.shaderSource(x, src); gl.compileShader(x); return x; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.clearColor(0, 0, 0, 0);
  }

  private tick = (): void => {
    if (!this.svg.isConnected) { this.stop(); return; }
    this.raf = requestAnimationFrame(this.tick);
    let fo: SVGForeignObjectElement | null = null, o = 0;
    for (const f of this.clips) {
      if (!f.isConnected) { this.clips.delete(f); clipVideo(f)?.remove(); continue; }
      const x = +(f.style.opacity || 0);
      if (x > o) { o = x; fo = f; }
    }
    const c = this.canvas, gl = this.gl, v = clipVideo(fo);
    if (!fo || !v || o < 0.01 || !gl || v.readyState < 2) { if (c.style.opacity !== '0') c.style.opacity = '0'; return; }
    /* follow the box the motion engine moves and fades */
    const r = fo.getBoundingClientRect(), h = this.host.getBoundingClientRect();
    c.style.left = `${r.left - h.left}px`; c.style.top = `${r.top - h.top}px`;
    c.style.width = `${r.width}px`; c.style.height = `${r.height}px`;
    c.style.opacity = String(o);
    /* a new frame only when the clip has moved on or another clip took over */
    if (v === this.last && v.currentTime === this.drawn) return;
    this.last = v; this.drawn = v.currentTime;
    gl.viewport(0, 0, c.width, c.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  stop(): void { cancelAnimationFrame(this.raf); this.canvas.remove(); for (const f of this.clips) clipVideo(f)?.remove(); delete this.svg.__stack; }
}

/* ref callback for each foreignObject that holds a stacked clip */
export function attachStack(fo: SVGForeignObjectElement | null): void {
  const svg = fo?.ownerSVGElement as Owner | null | undefined;
  const host = svg?.parentElement;
  if (!fo || !svg || !host) return;
  const st = svg.__stack ?? new Stack(svg, host);
  if (st.clips.has(fo)) return;
  st.clips.add(fo);
  /* WebKit decodes a video only at the size it is drawn, and inside a foreignObject that is tiny: the clip moves next to the
     canvas at its full 320 x 640 size, shrunk to a dot by a transform so it stays on screen (Safari pauses clips that are not). */
  const v = fo.querySelector('video') as Linked | null;
  if (!v) return;
  (fo as Box).__video = v; v.__fo = fo;
  Object.assign(v.style, { position: 'absolute', left: '0', top: '0', width: '320px', height: '640px', opacity: '0.01', transform: 'scale(0.01)', transformOrigin: '0 0', pointerEvents: 'none' });
  host.appendChild(v);
}

/* can this browser play the stacked clips: H.264 video and WebGL, and not asked to save data */
export function stackVideo(): boolean {
  if ((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData) return false;
  if (!document.createElement('video').canPlayType('video/mp4; codecs="avc1.4D401E"')) return false;
  try { return !!document.createElement('canvas').getContext('webgl'); } catch { return false; }
}
