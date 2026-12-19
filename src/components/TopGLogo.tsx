import React from 'react';

interface DiamondIconProps {
  className?: string;
  size?: number;
}

/**
 * Clean flat-vector Sky Blue (#00A8E8) Diamond icon for TopG currency and brand mark.
 */
export const DiamondIcon: React.FC<DiamondIconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <path d="M6.5 3.5H17.5L22 9.5L12 21L2 9.5L6.5 3.5Z" fill="#00A8E8" />
    <path d="M6.5 3.5L9.5 9.5H2L6.5 3.5Z" fill="#38BDF8" />
    <path d="M17.5 3.5L22 9.5H14.5L17.5 3.5Z" fill="#0284C7" />
    <path d="M9.5 9.5H14.5L12 21L9.5 9.5Z" fill="#0EA5E9" />
    <path d="M9.5 9.5L12 3.5L14.5 9.5H9.5Z" fill="#7DD3FC" />
  </svg>
);

interface TopGLogoProps {
  compact?: boolean;
}

/**
 * Flat-vector Royal Blue (#1A73E8) "G" mark + simple Sky Blue (#00A8E8) Diamond + TopG title.
 */
export const TopGLogo: React.FC<TopGLogoProps> = ({ compact = false }) => (
  <div className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
    <svg
      width={compact ? 30 : 34}
      height={compact ? 30 : 34}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="9" fill="#1A73E8" />
      <path
        d="M18.4 10.2C14.1 10.2 10.8 13.5 10.8 18C10.8 22.5 14.1 25.8 18.6 25.8C22.4 25.8 25.2 23.3 25.4 19.3V17.1H18.4V20.1H22.1C21.7 21.8 20.4 22.8 18.6 22.8C15.9 22.8 14.1 20.8 14.1 18C14.1 15.2 15.9 13.2 18.5 13.2C20 13.2 21.2 13.8 22 14.8L24.3 12.6C22.9 11 20.9 10.2 18.4 10.2Z"
        fill="#FFFFFF"
      />
    </svg>
    <div className="inline-flex items-center gap-1.5">
      <span className={`${compact ? 'text-lg' : 'text-xl'} font-bold tracking-tight text-[#111827]`}>
        TopG
      </span>
      <DiamondIcon size={compact ? 17 : 19} />
    </div>
  </div>
);
