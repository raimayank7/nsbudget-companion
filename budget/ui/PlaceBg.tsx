/* The moving place behind the helper on the Helper tab and in the wardrobe (owner 11 Dec 2026: every still picture becomes a
   video). The picture stays as the stage background, so it shows at once and is what people see with movement turned off, data
   saver, a slow line, or while the clip loads. The clip is a plain H.264 MP4 with no see-through parts, so every browser plays it,
   iPhone and Safari too. */
import { useEffect, useRef } from 'react';
import { slowNet } from './HelperArt';
import { placeClip } from './wardrobe';

const quiet = (): boolean => typeof document === 'undefined' || 'still' in document.documentElement.dataset
  || matchMedia('(prefers-reduced-motion: reduce)').matches
  || !!(navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData || slowNet();

export function PlaceBg({ id }: { id: string }) {
  const v = useRef<HTMLVideoElement>(null);
  const src = id && !quiet() ? placeClip(id) : '';
  useEffect(() => {
    const el = v.current;
    if (!el || !src) return;
    el.src = src;
    el.play().catch(() => { /* the picture behind it stays */ });
  }, [src]);
  if (!src) return null;
  return <video ref={v} className="place-clip" data-place-clip muted loop playsInline autoPlay preload="none" aria-hidden="true" tabIndex={-1} onPlaying={(e) => e.currentTarget.classList.add('on')} />;
}
