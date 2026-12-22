/** Sound bars that move while Priora is listening. */
export function VoiceWave({on}: {on: boolean}) {
  return (
    <span
      aria-hidden
      data-on={on}
      className={`wave h-7 shrink-0 items-center gap-[3px] ${
        on ? 'flex' : 'hidden sm:flex'
      }`}
    >
      {Array.from({length: 7}, (_, index) => (
        <i key={index} />
      ))}
    </span>
  );
}
