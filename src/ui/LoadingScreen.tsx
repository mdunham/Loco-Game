/** The key-art loading screen (styles live in index.html so it shows before the CSS bundle). */
export function LoadingScreen({ label = 'Raising steam…' }: { label?: string }) {
  return (
    <div className="loading-art" role="status" aria-label={label}>
      <div className="la-bg" />
      <img className="la-img" src="/art/key-art-960.webp" srcSet="/art/key-art-960.webp 960w, /art/key-art-1600.webp 1600w"
        sizes="(max-aspect-ratio: 3/4) 135vw, 100vw" alt="" decoding="async" />
      <div className="la-title"><h1>LOCO</h1></div>
      <div className="la-status">{label}<i /></div>
    </div>
  );
}
