// The StudyMate AI mark: an open book with a spark of an idea above it.

export default function Logo({ size = 32 }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="#6842e6" />
      <path
        d="M16 12.6c-1.8-1.5-4.2-2.1-6.8-2.1v10.4c2.6 0 5 .6 6.8 2.1 1.8-1.5 4.2-2.1 6.8-2.1V10.5c-2.6 0-5 .6-6.8 2.1z"
        fill="none"
        stroke="#fff"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M16 12.6V23" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="16" cy="6.9" r="1.5" fill="#bcd9ff" />
    </svg>
  );
}
