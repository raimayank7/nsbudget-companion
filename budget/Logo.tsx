/* The NSBudget logo: the emblem, then the word Budget in the NS letters. Each has a light and a dark version. */
export function Logo({ height }: { height: number }) {
  const mark = Math.round(height * 1.41);
  const words = Math.round(height * 3.223);
  return (
    <span className="nslogo" role="img" aria-label="NSBudget">
      {(['light', 'dark'] as const).map((mode) => (
        <span key={mode} className={'on-' + mode} aria-hidden="true">
          <img src={`./brand/mark-${mode}.webp`} alt="" width={mark} height={height} />
          <img src={`./brand/words-${mode}.svg`} alt="" width={words} height={height} />
        </span>
      ))}
    </span>
  );
}
