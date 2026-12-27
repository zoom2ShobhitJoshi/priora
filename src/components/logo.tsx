/** The same logo that Google shows on its sign-in screen. */
export function Logo() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small SVG needs no resizing
    <img
      src="/priora-logo.svg"
      alt="Priora"
      width={112}
      height={112}
      className="rounded-3xl"
    />
  );
}
