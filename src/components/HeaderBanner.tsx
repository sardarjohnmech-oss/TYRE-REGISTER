import React from 'react';

export const HeaderBanner: React.FC = () => {
  return (
    <header className="w-full mb-3 shrink-0">
      <div className="tyre-track relative w-full h-[76px] sm:h-[88px] rounded-full bg-[#E7F53D] shadow-[0_10px_26px_-10px_rgba(132,158,12,0.45)] flex items-center overflow-hidden border border-[#d4e325]">
        {/* Full-width Title Layer wiped/revealed by the rolling wheel center */}
        <div className="tyre-text-wipe relative z-10 w-full h-full flex items-center justify-center pl-3 pr-[72px] sm:px-24 select-none pointer-events-none">
          <h1 className="font-display font-black text-[clamp(19px,6.2cqw,30px)] sm:text-[48px] uppercase tracking-[0.04em] sm:tracking-[0.07em] leading-none flex items-center gap-2.5 sm:gap-5 whitespace-nowrap">
            <span
              className="text-[#0F172A]"
              style={{
                WebkitTextStroke: '0.6px rgba(255, 255, 255, 0.35)',
                textShadow: [
                  '-1px 1px 0 #334155',
                  '-2px 2px 0 #1E293B',
                  '-3px 3px 0 #0F172A',
                  '-4px 4px 0 #020617',
                  '-6px 7px 10px rgba(15, 23, 42, 0.34)',
                ].join(', '),
              }}
            >
              TYRE
            </span>
            <span
              className="text-white"
              style={{
                WebkitTextStroke: '1px #1E293B',
                textShadow: [
                  '-1px 1px 0 #E2E8F0',
                  '-2px 2px 0 #475569',
                  '-3px 3px 0 #1E3A8A',
                  '-4px 4px 0 #172554',
                  '-5px 5px 0 #0F172A',
                  '-7px 8px 12px rgba(15, 23, 42, 0.38)',
                ].join(', '),
              }}
            >
              REGISTER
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
