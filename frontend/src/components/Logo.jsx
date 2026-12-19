// The ShopMate AI mark: a price tag in highlighter yellow on ink.

export default function Logo({ size = 32 }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" fill="#101b2d" />
      <path d="M8 9.2A1.2 1.2 0 0 1 9.2 8h7.3a1.2 1.2 0 0 1 .85.35l7.3 7.3a1.2 1.2 0 0 1 0 1.7l-7.3 7.3a1.2 1.2 0 0 1-1.7 0l-7.3-7.3A1.2 1.2 0 0 1 8 16.5z" fill="#ffe450" />
      <circle cx="12.4" cy="12.4" r="1.7" fill="#101b2d" />
    </svg>
  );
}
