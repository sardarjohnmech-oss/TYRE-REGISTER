import React, { useId } from 'react';

interface BadgeProps {
  className?: string;
}

export const WheelySafeBadge: React.FC<BadgeProps> = ({
  className = 'w-9 h-9',
}) => {
  const clipId = useId();
  return (
  <svg
    viewBox="0 0 100 100"
    className={`shrink-0 select-none ${className}`}
    role="img"
    aria-label="Wheely Safe installed"
  >
    <title>Wheely Safe</title>
    <defs>
      <clipPath id={clipId}>
        <circle cx="50" cy="50" r="44" />
      </clipPath>
    </defs>
    {/* Outer black circle */}
    <circle cx="50" cy="50" r="49" fill="#0A0A0A" />
    {/* Lower amber/gold semicircle matching Wheely Safe badge */}
    <g clipPath={`url(#${clipId})`}>
      <rect x="0" y="49" width="100" height="51" fill="#F5B633" />
    </g>
    {/* Divider line */}
    <line x1="6" y1="49" x2="94" y2="49" stroke="#0A0A0A" strokeWidth="2.5" />
    {/* Top wordmark: wheely */}
    <text
      x="50"
      y="41.5"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="24.5"
      fontWeight="700"
      letterSpacing="-0.8"
      fontFamily="ui-rounded, 'Trebuchet MS', 'Segoe UI', Arial, sans-serif"
    >
      wheely
    </text>
    {/* Bottom wordmark: safe */}
    <text
      x="50"
      y="76"
      textAnchor="middle"
      fill="#0A0A0A"
      fontSize="31"
      fontWeight="900"
      letterSpacing="-1.2"
      fontFamily="ui-rounded, 'Trebuchet MS', 'Segoe UI', Arial, sans-serif"
    >
      safe
    </text>
  </svg>
  );
};

export const TpmsBadge: React.FC<BadgeProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 100 100"
    className={`shrink-0 select-none ${className}`}
    role="img"
    aria-label="TPMS installed"
  >
    <title>TPMS</title>
    {/* Outer black circle */}
    <circle cx="50" cy="50" r="49" fill="#0A0A0A" />
    {/* Tyre cross-section U-shape */}
    <path
      d="M27 20 H34 L34 29 Q27 42 30 57 L32.5 64 H67.5 L70 57 Q73 42 66 29 V20 H73 V30 Q81 44 76 62 L73 70 H27 L24 62 Q19 44 27 30 Z"
      fill="#FFEA00"
    />
    {/* Tread lugs along bottom */}
    <rect x="31" y="69" width="5" height="5" rx="1" fill="#FFEA00" />
    <rect x="39" y="69" width="5" height="5" rx="1" fill="#FFEA00" />
    <rect x="47.5" y="69" width="5" height="5" rx="1" fill="#FFEA00" />
    <rect x="56" y="69" width="5" height="5" rx="1" fill="#FFEA00" />
    <rect x="64" y="69" width="5" height="5" rx="1" fill="#FFEA00" />
    {/* Exclamation mark stem */}
    <rect x="45.5" y="21" width="9" height="26" rx="4.5" fill="#FFEA00" />
    {/* Exclamation mark dot */}
    <circle cx="50" cy="56" r="4.8" fill="#FFEA00" />
    {/* Bottom label: TPMS */}
    <text
      x="50"
      y="87.5"
      textAnchor="middle"
      fill="#FFEA00"
      fontSize="14.5"
      fontWeight="900"
      letterSpacing="0.8"
      fontFamily="Arial, Helvetica, sans-serif"
    >
      TPMS
    </text>
  </svg>
);

interface InstalledDevicesBadgesProps {
  wheelySafe?: boolean;
  tpms?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-5 h-5',
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-11 h-11',
};

const GAP_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'gap-1',
  sm: 'gap-2',
  md: 'gap-2.5',
  lg: 'gap-3',
};

export const InstalledDevicesBadges: React.FC<InstalledDevicesBadgesProps> = ({
  wheelySafe,
  tpms,
  size = 'md',
  className = '',
}) => {
  if (!wheelySafe && !tpms) return null;
  const iconSize = SIZE_CLASSES[size];
  return (
    <div
      className={`flex items-center ${GAP_CLASSES[size]} ${className}`}
      aria-label="Installed safety devices"
    >
      {wheelySafe && <WheelySafeBadge className={iconSize} />}
      {tpms && <TpmsBadge className={iconSize} />}
    </div>
  );
};
