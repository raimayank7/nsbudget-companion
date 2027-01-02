/* Asking how the helper feels, and sharing NSBudget (owner, 11 Dec 2026).
   1. After a few days of use, Home shows ONE full-screen question about the helper, once per NSBudget ID on this device.
      Happy: ask to post a WhatsApp Status with the 30-second recommendation video. Not happy: ask what to improve, sent by
      FormSubmit to Nivesh Sahayak only when the person presses Send (their words, the answer, the app version; no budget data).
   2. More › Recommend NSBudget: the same video, or a short message with the link, for friends and family.
   Only NSBudget shows these (App.tsx); the Companion never does. */
import { Frown, Heart, Link2, Meh, MessageSquare, Send, Share2, Smile, Video, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { budgetCode } from '../core/budgetid';
import { getDevice, setDevice } from '../core/db';
import type { Overview } from '../core/read';
import { VERSION } from '../version';
import { Gullu } from './Gullu';
import { helperName } from './helper';
import { feel } from './motion';
import { say, useRoute } from './kit';

export const SITE_URL = 'https://budget.niveshsahayak.in/';
/* FormSubmit address of Nivesh Sahayak (an alias, so no email address is in the app) */
const FORM = 'https://formsubmit.co/ajax/08205137b14cf6d7ee97865c8e748e9c';
const USED = 'used-days';
const DAYS_BEFORE_ASKING = 5;
const askedKey = (code: string): string => 'helper-ask-' + code;
/* the day on this device's own clock (not UTC: in India a day starts five and a half hours before UTC's) */
const localDay = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* one video, in English with the Ava and Brian voices (owner, 11 Dec 2026) */
export const VIDEO = 'share/nsbudget.mp4';
const VIDEO_NAME = 'NSBudget - Gullu and Nidhi.mp4';
export const SHARE_TEXT = `I keep track of my money with NSBudget. It is free, needs no sign-up, and the data stays on my own phone. Try it: ${SITE_URL}`;

/* ---------- sharing ---------- */
let video: File | null = null;
async function getVideo(): Promise<File> {
  if (video) return video;
  const r = await fetch(VIDEO, { cache: 'force-cache' });
  if (!r.ok) throw new Error('video');
  return (video = new File([await r.blob()], VIDEO_NAME, { type: 'video/mp4' }));
}
/* Phones: the share sheet with the video, so the person picks WhatsApp and then My status. Elsewhere the video is saved
   and WhatsApp opens with the message, so it can be attached by hand. */
export async function shareVideo(): Promise<'shared' | 'saved' | 'failed' | 'again'> {
  let file: File;
  try { file = await getVideo(); } catch { return 'failed'; }
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: SHARE_TEXT }); return 'shared'; } catch (e) { const name = (e as Error)?.name;
      /* fetching took so long that the browser no longer counts the tap */
      return name === 'AbortError' ? 'shared' : name === 'NotAllowedError' ? 'again' : 'failed'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  open('https://wa.me/?text=' + encodeURIComponent(SHARE_TEXT), '_blank', 'noopener');
  return 'saved';
}
export function shareLink(): void {
  if (navigator.share) void navigator.share({ title: 'NSBudget', text: SHARE_TEXT }).catch(() => undefined);
  else open('https://wa.me/?text=' + encodeURIComponent(SHARE_TEXT), '_blank', 'noopener');
}

/* ---------- when to ask ---------- */
/* the days Home was opened (only the count matters; kept on this device, at most the last 10) */
export async function noteUse(day: string): Promise<number> {
  const list = (await getDevice<string[]>(USED)) ?? [];
  if (!list.includes(day)) { list.push(day); await setDevice(USED, list.slice(-10)); }
  return list.length;
}
export async function shouldAsk(budgetId: string, day: string): Promise<string | null> {
  if (!feel('gullu')) return null;
  const code = await budgetCode(budgetId);
  if (await getDevice(askedKey(code))) return null;
  return (await noteUse(day)) >= DAYS_BEFORE_ASKING ? code : null;
}
export const markAsked = (code: string, answer: string): Promise<void> => setDevice(askedKey(code), { answer, at: new Date().toISOString() });

/* ---------- sending what to improve ---------- */
export async function sendImprove(p: { mood: string; words: string; reply: string; helper: string }): Promise<boolean> {
  try {
    const r = await fetch(FORM, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ _subject: `NSBudget feedback: ${p.mood}`, _template: 'table', _captcha: 'false',
        answer: p.mood, what_to_improve: p.words, reply_to: p.reply || '(not given)', helper: p.helper, version: VERSION }),
    });
    const j = (await r.json().catch(() => ({}))) as { success?: string | boolean };
    return r.ok && String(j.success) === 'true';
  } catch { return false; }
}

/* ---------- the full-screen question on Home ---------- */
type Step = 'ask' | 'happy' | 'improve' | 'thanks';
export function HelperAsk({ view }: { view: Overview }) {
  const route = useRoute();
  const [code, setCode] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('ask');
  const [mood, setMood] = useState('');
  const box = useRef<HTMLDialogElement>(null);
  const home = route.page === '';
  useEffect(() => {
    if (!home || code) return;
    let stop = false, t = 0;
    /* a moment after Home opens or comes back into view (an app left open counts the new day too), never over another box */
    const check = (): void => {
      clearTimeout(t);
      if (document.visibilityState !== 'visible') return;
      t = window.setTimeout(() => void shouldAsk(view.settings.budgetId, localDay()).then((c) => {
        if (!stop && c && !document.querySelector('dialog[open]')) setCode(c);
      }), 2500);
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => { stop = true; clearTimeout(t); document.removeEventListener('visibilitychange', check); };
  }, [home, view.settings.budgetId, code]);
  useEffect(() => { if (code && !box.current?.open) box.current?.showModal(); }, [code]);
  if (!code) return null;
  const name = helperName();
  const done = (answer: string): void => { void markAsked(code, answer); box.current?.close(); setCode(null); };
  const pick = (m: string): void => { setMood(m); void markAsked(code, m); setStep(m === 'love' ? 'happy' : 'improve'); };
  return (
    <dialog ref={box} className="ask-full" aria-labelledby="ask-h" data-helper-ask={step} onCancel={(e) => { e.preventDefault(); done(mood || 'closed'); }}>
      <button type="button" className="icon plain-button ask-x" aria-label="Close" onClick={() => done(mood || 'closed')}><X aria-hidden="true" /></button>
      <div className="ask-in">
        <Gullu mood={step === 'improve' ? 'think' : step === 'ask' ? 'wave' : 'cheer'} size={150} lively />
        {step === 'ask' ? <>
          <h2 id="ask-h">How do you like {name}?</h2>
          <p>You have used NSBudget for a few days now. Tell us honestly, it takes one tap.</p>
          <div className="ask-moods">
            <button type="button" onClick={() => pick('love')} data-mood="love"><Smile aria-hidden="true" />I like {name}</button>
            <button type="button" onClick={() => pick('okay')} data-mood="okay"><Meh aria-hidden="true" />It is okay</button>
            <button type="button" onClick={() => pick('not')} data-mood="not"><Frown aria-hidden="true" />Not really</button>
          </div>
        </> : step === 'happy' ? <Happy name={name} close={() => done('love')} /> : step === 'improve' ? (
          <Improve mood={mood} name={name} sent={() => setStep('thanks')} close={() => done(mood)} />
        ) : <>
          <h2 id="ask-h">Thank you!</h2>
          <p>We read every message and use it to make NSBudget better.</p>
          <button type="button" className="main" onClick={() => done(mood)}>Back to Home</button>
        </>}
      </div>
    </dialog>
  );
}

function Happy({ name, close }: { name: string; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const go = async (): Promise<void> => {
    setBusy(true);
    const r = await shareVideo();
    setBusy(false);
    if (r === 'failed') return say('The video could not be opened. Check the internet and try again.');
    if (r === 'again') return say('The video is ready. Tap Share the video again.');
    if (r === 'saved') say('The video is saved. In WhatsApp, open Updates, then add it to My status.');
    close();
  };
  return <>
    <h2 id="ask-h"><Heart className="hi" aria-hidden="true" />{name} is so happy!</h2>
    <p>Could you give NSBudget a minute? Post this 30-second video as your WhatsApp Status, so friends and family can find it too.</p>
    <button type="button" className="main" onClick={() => void go()} disabled={busy} data-share-video><Video aria-hidden="true" />{busy ? 'Getting the video…' : 'Share the video'}</button>
    <p className="soft small">In WhatsApp choose <strong>My status</strong>. The video is about 30 seconds. Nothing about your budget is in it.</p>
    <button type="button" className="plain-button" onClick={close}>Not now</button>
  </>;
}

function Improve({ mood, name, sent, close }: { mood: string; name: string; sent: () => void; close: () => void }) {
  const [words, setWords] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const send = async (): Promise<void> => {
    if (words.trim().length < 5) return setProblem('Please write a few words first.');
    setBusy(true); setProblem('');
    const ok = await sendImprove({ mood, words: words.trim().slice(0, 2000), reply: reply.trim().slice(0, 120), helper: name });
    setBusy(false);
    if (ok) sent(); else setProblem('It could not be sent. Check the internet and try again.');
  };
  return <>
    <h2 id="ask-h"><MessageSquare className="hi" aria-hidden="true" />What can we improve?</h2>
    <p>Thank you for being honest. What would make {name} and NSBudget better for you?</p>
    <label className="ask-field">Your words<textarea rows={4} maxLength={2000} value={words} onChange={(e) => { setWords(e.target.value); setProblem(''); }} data-improve /></label>
    <label className="ask-field">WhatsApp number or email, if you want a reply (optional)<input maxLength={120} value={reply} onChange={(e) => setReply(e.target.value)} autoComplete="off" /></label>
    {problem ? <p role="alert" className="problem">{problem}</p> : null}
    <button type="button" className="main" onClick={() => void send()} disabled={busy} data-send-improve><Send aria-hidden="true" />{busy ? 'Sending…' : 'Send'}</button>
    <p className="soft small">Only what you write here, your answer, the app version and your helper's name are sent to Nivesh Sahayak (by FormSubmit). Nothing from your budget.</p>
    <button type="button" className="plain-button" onClick={close}>Not now</button>
  </>;
}

/* ---------- More › Recommend NSBudget ---------- */
export function RecommendPage() {
  const [busy, setBusy] = useState(false);
  const video = async (): Promise<void> => {
    setBusy(true);
    const r = await shareVideo();
    setBusy(false);
    if (r === 'failed') say('The video could not be opened. Check the internet and try again.');
    if (r === 'again') say('The video is ready. Tap Share the video again.');
    if (r === 'saved') say('The video is saved. In WhatsApp, open Updates, then add it to My status.');
  };
  const copy = (): void => void navigator.clipboard?.writeText(SHARE_TEXT).then(() => say('Copied. Paste it in any chat.'), () => say('Could not copy.'));
  return (
    <div className="recommend">
      <div className="head"><h1 tabIndex={-1}>Recommend NSBudget</h1></div>
      <section aria-labelledby="rec-h" className="rec-hero">
        <Gullu mood="wave" size={120} lively />
        <div>
          <h2 id="rec-h"><Heart className="hi" aria-hidden="true" />Help a friend keep track of money</h2>
          <p>NSBudget is free and has no sign-up. Share it with friends and family; their budget stays on their own phone too.</p>
        </div>
      </section>
      <section aria-labelledby="rec-v">
        <h2 id="rec-v"><Video className="hi" aria-hidden="true" />A 30-second video</h2>
        <p>Gullu and Nidhi tell why NSBudget helps. Post it as your WhatsApp Status or send it in a chat.</p>
        <video className="rec-video" src={VIDEO} controls preload="none" playsInline poster="share/poster.webp" />
        <button type="button" className="main" onClick={() => void video()} disabled={busy} data-share-video><Share2 aria-hidden="true" />{busy ? 'Getting the video…' : 'Share the video'}</button>
      </section>
      <section aria-labelledby="rec-l">
        <h2 id="rec-l"><Link2 className="hi" aria-hidden="true" />Share the link</h2>
        <p className="rec-text">{SHARE_TEXT}</p>
        <div className="row">
          <button type="button" onClick={() => shareLink()} data-share-link><Share2 aria-hidden="true" />Share</button>
          <button type="button" onClick={copy}>Copy</button>
        </div>
      </section>
    </div>
  );
}
