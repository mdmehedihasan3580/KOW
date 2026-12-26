interface KowLogoProps {
  height?: number;
  className?: string;
}

/**
 * Exact KOW brand wordmark SVG provided by the user.
 * Uses CSS theme tokens so it adapts cleanly between Light (#275BFF / #17191D)
 * and Dark (#8CA9FF / #F8F9FB) modes with zero extra image requests.
 */
export function KowLogo({ height = 24, className = '' }: KowLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 202 66"
      style={{ height, width: 'auto' }}
      className={className}
      role="img"
      aria-label="KOW"
    >
      <g transform="translate(2 2) scale(1)">
        <path
          d="M5 23V39"
          fill="none"
          stroke="var(--kow-primary)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M20 6V56M52 9L29 31L52 53M20 31H29"
          fill="none"
          stroke="var(--kow-text)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M120 31a24.5 24.5 0 1 1-49 0a24.5 24.5 0 1 1 49 0 M134 7L147 55L163 14L179 55L192 7"
          fill="none"
          stroke="var(--kow-text)"
          strokeWidth="11.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
