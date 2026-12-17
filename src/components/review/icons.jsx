// Small drawn marks. Typed glyphs for these fall through to whatever system font has
// them, which differs by phone; a path looks the same everywhere.
const base = { viewBox: '0 0 24 24', 'aria-hidden': true, focusable: 'false' };

export function NoteIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M9.5 17.5V5.2l9-1.9v12.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="7" cy="17.6" rx="2.7" ry="2.2" fill="currentColor" />
      <ellipse cx="16" cy="15.6" rx="2.7" ry="2.2" fill="currentColor" />
    </svg>
  );
}

export function BarsIcon(props) {
  return (
    <svg {...base} {...props}>
      <rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor" />
      <rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor" />
    </svg>
  );
}

export function SparkIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 2c.9 5.5 4.5 9.1 10 10-5.5.9-9.1 4.5-10 10-.9-5.5-4.5-9.1-10-10 5.5-.9 9.1-4.5 10-10z" fill="currentColor" />
    </svg>
  );
}

export function OutIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
