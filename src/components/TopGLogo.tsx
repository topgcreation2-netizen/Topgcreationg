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

export const TOPG_LOGO_SRC = '/assets/aistudio/IMG_a5625fc0-78e0-45da-80fd-30922b0f0ec4_10dec334.jpg';

interface TopGLogoProps {
  compact?: boolean;
}

/**
 * TopG brand mark displaying the uploaded blue "G" with diamond emblem + TopG wordmark.
 */
export const TopGLogo: React.FC<TopGLogoProps> = ({ compact = false }) => (
  <div className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
    <div
      className={`relative overflow-hidden rounded-lg bg-white shrink-0 ${
        compact ? 'w-8 h-8' : 'w-9 h-9'
      }`}
    >
      <img
        src={TOPG_LOGO_SRC}
        alt="TopG logo"
        className="absolute max-w-none w-[225%] h-auto left-[-62.5%] top-[-73%] pointer-events-none select-none mix-blend-multiply"
      />
    </div>
    <span className={`${compact ? 'text-lg' : 'text-xl'} font-bold tracking-tight text-[#111827]`}>
      Top<span className="text-[#1A73E8]">G</span>
    </span>
  </div>
);
