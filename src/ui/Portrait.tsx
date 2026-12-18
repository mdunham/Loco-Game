/**
 * Character portrait. The supplied portrait JPGs live only on the owner's PC
 * (design/portraits/), so v1 uses an initial-letter badge as a documented
 * fallback. Drop the files into public/portraits/ and set USE_PORTRAIT_FILES.
 */
const USE_PORTRAIT_FILES = false;

export function Portrait({ name, file }: { name: string; file?: string }) {
  if (USE_PORTRAIT_FILES && file) return <img className="portrait" src={`/portraits/${file}`} alt={name} />;
  return (
    <span className="portrait badge" aria-hidden="true">
      {name.slice(0, 1)}
    </span>
  );
}
