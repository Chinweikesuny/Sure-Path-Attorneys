/**
 * Accessible skip link that is hidden until focused, letting keyboard users
 * bypass the header and navigation. Placed first in the public layout.
 */
export function SkipLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-navy-800 focus:px-5 focus:py-3 focus:text-paper focus:rounded-[var(--radius-blob)]"
    >
      Skip to main content
    </a>
  );
}
