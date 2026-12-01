/* A panel that slides up from the bottom of a phone. Computers show it in the middle. */
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { still } from './motion';

/* Slides the panel away, then closes it. */
export function shut(d: HTMLDialogElement | null): void {
  if (!d?.open || d.dataset.shut) return;
  if (still() || document.hidden) return d.close();
  d.dataset.shut = '1';
  setTimeout(() => {
    delete d.dataset.shut;
    if (d.open) d.close();
  }, 170);
}

export function Sheet({ title, className = '', box, onClose, onKeyDown, children }: {
  title: string; className?: string; box: RefObject<HTMLDialogElement | null>; onClose: () => void; onKeyDown?: (e: KeyboardEvent<HTMLDialogElement>) => void; children: ReactNode;
}) {
  const id = useId();
  const head = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current!.open) box.current!.showModal();
  }, []);
  /* The top of the panel can be dragged down to close it. The Close button does the same thing. */
  useEffect(() => {
    const el = head.current!;
    let y: number | null = null;
    const start = (e: TouchEvent): void => {
      y = e.touches.length === 1 && innerWidth < 640 ? e.touches[0]!.clientY : null;
    };
    const drag = (e: TouchEvent): void => {
      if (y === null || !box.current) return;
      if (e.cancelable) e.preventDefault();
      box.current.style.transition = 'none';
      box.current.style.translate = `0 ${Math.max(0, e.touches[0]!.clientY - y)}px`;
    };
    const end = (e: TouchEvent): void => {
      if (y === null || !box.current) return;
      const far = e.type === 'touchend' && (e.changedTouches[0]?.clientY ?? y) - y > 90;
      y = null;
      box.current.style.transition = '';
      if (far) shut(box.current);
      else box.current.style.translate = '';
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', drag, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', drag);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);
  return (
    <dialog ref={box} className={'sheet ' + className} aria-labelledby={id} onClose={onClose} onKeyDown={onKeyDown}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        shut(e.currentTarget);
      }} onClick={(e) => e.target === e.currentTarget && shut(e.currentTarget)}>
      <div className="sheet-in">
        <div className="sheet-head" ref={head}><h2 id={id}>{title}</h2><button type="button" className="icon plain-button" onClick={() => shut(box.current)}><X size={22} aria-hidden="true" /><span className="sr">Close</span></button></div>
        {children}
      </div>
    </dialog>
  );
}
