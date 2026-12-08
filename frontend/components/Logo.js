export default function Logo({ size = 28 }) {
  // original mark: a map pin whose hole is a magnifier
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 2C9.9 2 5 6.7 5 12.6c0 7.6 9.1 16.2 10.4 17.3.4.3.8.3 1.2 0C17.9 28.800 27 20.200 27 12.600 27 6.700 22.100 2 16 2z" fill="#0b7a75" />
      <circle cx="15" cy="12.500" r="5" fill="none" stroke="#fff" strokeWidth="2.200" />
      <path d="M18.800 16.300l3.400 3.400" stroke="#f2a516" strokeWidth="2.600" strokeLinecap="round" />
    </svg>
  );
}
