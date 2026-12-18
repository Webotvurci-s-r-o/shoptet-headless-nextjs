/** Shopping bag, 24 px grid, 1.5 stroke. Decorative: label the parent control. */
export function Bag({ className = "size-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      data-bag-icon
      className={`flex-none fill-none stroke-current ${className}`}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5.2 8.5h13.6l.9 11.2a1 1 0 0 1-1 1.1H5.3a1 1 0 0 1-1-1.1z" />
      <path d="M8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5" />
    </svg>
  );
}
