import React from 'react';

export const HeaderBanner: React.FC = () => {
  return (
    <header className="w-full mb-3 shrink-0">
      <div
        className="tyre-track glass-purple relative w-full h-[76px] sm:h-[88px] rounded-full flex items-center overflow-hidden border border-[#A394E4]/70"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 34% 120% at 54% 12%, rgba(218, 211, 252, 0.48) 0%, rgba(163, 148, 228, 0.16) 44%, transparent 72%), linear-gradient(90deg, rgba(52, 34, 147, 0.42) 0%, rgba(88, 65, 209, 0) 14%, rgba(255, 255, 255, 0.08) 46%, rgba(235, 230, 255, 0.34) 55%, rgba(138, 120, 238, 0.12) 63%, rgba(66, 46, 180, 0.28) 100%), linear-gradient(178deg, #8674EE 0%, #5C45D6 24%, #523DC2 64%, #3B28A2 100%)',
        }}
      >
        {/* Top curved glass specular reflection rim */}
        <div
          className="absolute inset-x-4 top-[3px] h-[36%] rounded-full pointer-events-none z-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(255, 255, 255, 0.44) 0%, rgba(218, 211, 252, 0.12) 60%, rgba(255, 255, 255, 0) 100%)',
          }}
        />
        {/* Crisp vertical glass shine band echoing the Lumine mug highlight */}
        <div
          className="hidden sm:block absolute top-0 bottom-0 left-[54%] w-[10%] pointer-events-none z-0 blur-[1px]"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(226,220,255,0.28) 42%, rgba(255,255,255,0.42) 56%, rgba(218,211,252,0.12) 78%, rgba(255,255,255,0) 100%)',
          }}
        />
        {/* Subtle luminous hairline curve mirroring the mug surface graphic */}
        <svg
          viewBox="0 0 1200 90"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-0 opacity-35"
        >
          <path
            d="M 760 -4 Q 690 48 520 56 L 260 56"
            fill="none"
            stroke="#DAD3FC"
            strokeWidth="1.4"
          />
          <path
            d="M 760 -4 Q 772 52 840 94"
            fill="none"
            stroke="#DAD3FC"
            strokeWidth="1.2"
          />
        </svg>

        {/* Full-width Title Layer wiped/revealed by the rolling wheel center */}
        <div className="tyre-text-wipe relative z-10 w-full h-full flex items-center justify-center pl-3 pr-[72px] sm:px-24 select-none pointer-events-none">
          <h1 className="font-display font-extrabold text-[clamp(24px,7.5cqw,34px)] sm:text-[54px] tracking-[-0.035em] leading-none pb-1 whitespace-nowrap">
            <span className="text-[#E0DAFF] drop-shadow-[0_1px_3px_rgba(32,18,112,0.35)]">
              Tyre
            </span>{' '}
            <span className="text-white drop-shadow-[0_2px_6px_rgba(32,18,112,0.45)]">
              Register
            </span>
          </h1>
        </div>

        {/* Full-width Rolling Tyre riding in front of the wipe edge */}
        <div className="tyre-mover absolute left-0 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center pointer-events-none">
          <svg
            viewBox="0 0 120 120"
            className="tyre-spinner w-[64px] h-[64px] sm:w-[76px] sm:h-[76px] drop-shadow-[0_4px_8px_rgba(0,0,0,0.35)]"
            aria-hidden="true"
          >
            {/* Outer treaded tyre */}
            <circle cx="60" cy="60" r="56" fill="#18181B" />
            {/* Tread lugs around circumference */}
            <circle
              cx="60"
              cy="60"
              r="54.5"
              fill="none"
              stroke="#09090B"
              strokeWidth="4"
              strokeDasharray="6 4"
            />
            {/* Sidewall ring */}
            <circle
              cx="60"
              cy="60"
              r="45"
              fill="#27272A"
              stroke="#3F3F46"
              strokeWidth="2"
            />
            <circle
              cx="60"
              cy="60"
              r="37"
              fill="none"
              stroke="#18181B"
              strokeWidth="2"
            />
            {/* Chrome / Metallic Steel Wheel Rim */}
            <defs>
              <radialGradient id="rimGrad" cx="45%" cy="40%" r="60%">
                <stop offset="0%" stopColor="#F8FAFC" />
                <stop offset="55%" stopColor="#CBD5E1" />
                <stop offset="100%" stopColor="#64748B" />
              </radialGradient>
            </defs>
            <circle
              cx="60"
              cy="60"
              r="32"
              fill="url(#rimGrad)"
              stroke="#475569"
              strokeWidth="2"
            />
            {/* Inner dish shadow */}
            <circle
              cx="60"
              cy="60"
              r="24"
              fill="#94A3B8"
              stroke="#475569"
              strokeWidth="1.5"
            />
            <circle cx="60" cy="60" r="21" fill="url(#rimGrad)" />
            {/* Vent holes around rim */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x = 60 + Math.cos(rad) * 26.5;
              const y = 60 + Math.sin(rad) * 26.5;
              return (
                <circle
                  key={`vent-${deg}`}
                  cx={x}
                  cy={y}
                  r="2.4"
                  fill="#1E293B"
                />
              );
            })}
            {/* 10 Lug Nuts */}
            {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x = 60 + Math.cos(rad) * 16;
              const y = 60 + Math.sin(rad) * 16;
              return (
                <circle
                  key={`lug-${deg}`}
                  cx={x}
                  cy={y}
                  r="2.1"
                  fill="#334155"
                  stroke="#E2E8F0"
                  strokeWidth="0.6"
                />
              );
            })}
            {/* Center Axle Hub Cap */}
            <circle
              cx="60"
              cy="60"
              r="11"
              fill="#1E293B"
              stroke="#475569"
              strokeWidth="1.5"
            />
            <circle cx="60" cy="60" r="6" fill="#0F172A" />
          </svg>
        </div>
      </div>
    </header>
  );
};
