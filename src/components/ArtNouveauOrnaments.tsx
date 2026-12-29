import type { AcademyClass } from '../types/academy';
import { CLASS_META } from '../utils/academyRules';

export function NouveauCorner({
  position = 'tl',
  className = 'w-7 h-7 text-[#9b7432]/70',
}: {
  position?: 'tl' | 'tr' | 'bl' | 'br';
  className?: string;
}) {
  const rotateMap = {
    tl: '',
    tr: 'scale-x-[-1]',
    bl: 'scale-y-[-1]',
    br: 'scale-x-[-1] scale-y-[-1]',
  };

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`${className} ${rotateMap[position]} pointer-events-none select-none`}
    >
      <path
        d="M2 34V14C2 7.37258 7.37258 2 14 2H34"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M6 26C6 14 14 6 26 6"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.7"
      />
      <circle cx="9.5" cy="9.5" r="2" stroke="currentColor" strokeWidth="1" />
      <path
        d="M15 2.5C15 5.5 13 7.5 10 8"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeLinecap="round"
        opacity="0.65"
      />
    </svg>
  );
}

export function NouveauDivider({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
      <span className="h-px flex-1 bg-hairline" />
      <svg viewBox="0 0 40 16" fill="none" className="w-10 h-4 text-gold/80 shrink-0">
        <path
          d="M2 8C9 8 13 2 20 8C27 14 31 8 38 8"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <path
          d="M20 2L22.5 8L20 14L17.5 8L20 2Z"
          stroke="currentColor"
          strokeWidth="0.9"
          fill="#f7f1e6"
        />
      </svg>
      <span className="h-px flex-1 bg-hairline" />
    </div>
  );
}

export function ClassEmblem({
  academyClass,
  className = 'w-5 h-5',
}: {
  academyClass: AcademyClass;
  className?: string;
}) {
  const color = CLASS_META[academyClass].primaryColor;

  if (academyClass === 'SOLAR') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" stroke={color} strokeWidth="1.5" />
        <path
          d="M12 2.5V5.5M12 18.5V21.5M2.5 12H5.5M18.5 12H21.5M5.3 5.3L7.4 7.4M16.6 16.6L18.7 18.7M18.7 5.3L16.6 7.4M7.4 16.6L5.3 18.7"
          stroke={color}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (academyClass === 'GLOOM') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M15.8 4.2A8 8 0 1 0 19.8 15.2A6.2 6.2 0 1 1 15.8 4.2Z"
          stroke={color}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="16.8" cy="7.2" r="1.1" fill={color} />
      </svg>
    );
  }

  if (academyClass === 'FABBLE') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 20C12 13 6 11 5 5C10 5 12 8.5 12 12C12 8.5 14 5 19 5C18 11 12 13 12 20Z"
          stroke={color}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M12 20V11" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3.5C12 3.5 6.5 10.2 6.5 14.3A5.5 5.5 0 0 0 17.5 14.3C17.5 10.2 12 3.5 12 3.5Z"
        stroke={color}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M9.8 14.8C10 16.2 11 17 12.2 17"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
