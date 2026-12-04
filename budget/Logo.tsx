/* The NSBudget logo: the emblem, then the word Budget in the NS letters. Each has a light and a dark version.
   animate (owner 4 Dec 2026): once per visit the emblem draws itself (the same drawing as NSBiz's loading screen),
   the real emblem appears over it and the word wipes in. Nothing moves for people who turn animations off. */
function firstTime(): boolean {
  try {
    if (sessionStorage.getItem('nsb-logo-anim')) return false;
    sessionStorage.setItem('nsb-logo-anim', '1');
    return true;
  } catch {
    return false;
  }
}

export function Logo({ height, animate = false }: { height: number; animate?: boolean }) {
  const mark = Math.round(height * 1.41);
  const words = Math.round(height * 3.223);
  const play = animate && firstTime();
  return (
    <span className={'nslogo' + (play ? ' nslogo-anim' : '')} role="img" aria-label="NSBudget">
      {(['light', 'dark'] as const).map((mode) => (
        <span key={mode} className={'on-' + mode} aria-hidden="true" style={{ gap: Math.max(6, Math.round(height * 0.14)) }}>
          <span className="nslogo-em">
            <img src={`./brand/mark-${mode}.webp`} alt="" width={mark} height={height} />
            {play ? <img className="nslogo-draw" src={`./brand/draw-${mode}.svg?${Date.now()}`} alt="" width={mark} height={height} /> : null}
          </span>
          <img className="nslogo-words" src={`./brand/words-${mode}.svg`} alt="" width={words} height={height} style={{ top: Math.round(height * 0.04) }} />
        </span>
      ))}
    </span>
  );
}
