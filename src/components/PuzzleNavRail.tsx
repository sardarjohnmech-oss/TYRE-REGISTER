import React from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ClipboardList,
  Download,
  Gauge,
  PackagePlus,
  TableProperties,
} from 'lucide-react';

export interface PuzzleNavItem {
  id: string;
  label: string;
  title?: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}

interface PuzzleNavRailProps {
  items: PuzzleNavItem[];
}

/**
 * Precision interlocking vertical jigsaw SVG path (84 x 92 px viewBox).
 * Body spans x: 5..79 (74px wide), y: 14..76 (62px tall), corner radius 9.
 * Classic pinched-waist rounded male tab protrudes y: 76..89.5.
 * Exact mirrored female socket carves y: 14..27.5 (exact -62px shift).
 */
function getPuzzlePath(variant: 'first' | 'middle' | 'last'): string {
  const topEdge =
    variant === 'first'
      ? 'M 14 14 L 70 14 Q 79 14 79 23'
      : 'M 14 14 L 35 14 C 36.2 17 31.2 18.8 31.8 23.6 C 32.3 26.8 36.8 27.6 42 27.6 C 47.2 27.6 51.7 26.8 52.2 23.6 C 52.8 18.8 47.8 17 49 14 L 70 14 Q 79 14 79 23';

  const rightEdge = 'L 79 67 Q 79 76 70 76';

  const bottomEdge =
    variant === 'last'
      ? 'L 14 76 Q 5 76 5 67'
      : 'L 49 76 C 47.8 79 52.8 80.8 52.2 85.6 C 51.7 88.8 47.2 89.6 42 89.6 C 36.8 89.6 32.3 88.8 31.8 85.6 C 31.2 80.8 36.2 79 35 76 L 14 76 Q 5 76 5 67';

  return `${topEdge} ${rightEdge} ${bottomEdge} L 5 23 Q 5 14 14 14 Z`;
}

export const PuzzleNavRail: React.FC<PuzzleNavRailProps> = ({ items }) => {
  return (
    <aside
      aria-label="Primary navigation"
      className="flex md:flex-col items-center md:justify-start md:w-[88px] shrink-0"
    >
      {/* Mobile: compact horizontal scrollable glass tiles */}
      <div className="w-full flex md:hidden items-center gap-2.5 overflow-x-auto py-1 px-0.5 matrix-scroll">
        {items.map((item) => (
          <button
            key={`mob-${item.id}`}
            type="button"
            onClick={item.onClick}
            title={item.title}
            className={`w-[64px] h-[64px] rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shrink-0 border ${
              item.active
                ? 'glass-purple text-white border-[#A394E4]/70'
                : 'glass-nav-tile text-slate-800 hover:text-[#38269C]'
            }`}
          >
            {item.icon}
            <span className="text-[9px] font-bold tracking-wider uppercase">
              {item.label}
            </span>
          </button>
        ))}
      </div>

      {/* Desktop: tightly assembled 3D glossy interlocking jigsaw puzzle column */}
      <div className="hidden md:flex flex-col items-center w-[88px] -mt-[14px] pb-4 select-none">
        {items.map((item, idx) => {
          const variant: 'first' | 'middle' | 'last' =
            idx === 0
              ? 'first'
              : idx === items.length - 1
                ? 'last'
                : 'middle';
          const path = getPuzzlePath(variant);
          const inactiveGradId = `pzl-off-${item.id}`;
          const activeGradId = `pzl-on-${item.id}`;
          const glossGradId = `pzl-gloss-${item.id}`;
          const clipId = `pzl-clip-${item.id}`;

          // 92px height - 62px body = 30px exact zero-gap snap;
          // -mt-[21px] creates a uniform 9px (~2.4mm) breathing gap between pieces.
          const overlapClass = idx === 0 ? '' : '-mt-[21px]';

          // Strictly positioned safe zone clear of top socket (y=27.6) and bottom tab (y=76).
          // Do NOT mix `relative` with `absolute` here.
          const safeBoxClass =
            variant === 'first'
              ? 'top-[14px] h-[62px]'
              : 'top-[28px] h-[48px]';

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              title={item.title}
              aria-current={item.active ? 'page' : undefined}
              className={`group relative block w-[84px] h-[92px] ${overlapClass} shrink-0 cursor-pointer transition-transform duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5742C6] rounded-xl ${
                item.active
                  ? 'z-30 translate-x-[4px]'
                  : 'z-10 hover:z-20 hover:translate-x-[2px]'
              }`}
            >
              <svg
                viewBox="0 0 84 92"
                width="84"
                height="92"
                aria-hidden="true"
                className={`absolute inset-0 w-full h-full overflow-visible transition-all duration-200 ${
                  item.active
                    ? 'drop-shadow-[0_10px_16px_rgba(52,34,147,0.44)]'
                    : 'drop-shadow-[0_3px_6px_rgba(66,46,180,0.14)] group-hover:drop-shadow-[0_6px_12px_rgba(87,66,198,0.26)]'
                }`}
              >
                <defs>
                  {/* Active glossy royal purple glass face */}
                  <linearGradient
                    id={activeGradId}
                    x1="15%"
                    y1="0%"
                    x2="85%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#8A78EF" />
                    <stop offset="30%" stopColor="#614AD9" />
                    <stop offset="68%" stopColor="#4F3BC0" />
                    <stop offset="100%" stopColor="#3B28A2" />
                  </linearGradient>

                  {/* Inactive frosted white-lavender glass face */}
                  <linearGradient
                    id={inactiveGradId}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="55%" stopColor="#F6F4FE" />
                    <stop offset="100%" stopColor="#E9E5FC" />
                  </linearGradient>

                  {/* Delicate top-to-mid glass gloss reflection */}
                  <linearGradient
                    id={glossGradId}
                    x1="0%"
                    y1="0%"
                    x2="0%"
                    y2="100%"
                  >
                    <stop
                      offset="0%"
                      stopColor="#FFFFFF"
                      stopOpacity={item.active ? 0.34 : 0.85}
                    />
                    <stop
                      offset="55%"
                      stopColor="#FFFFFF"
                      stopOpacity={item.active ? 0.06 : 0.18}
                    />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
                  </linearGradient>

                  <clipPath id={clipId}>
                    <path d={path} />
                  </clipPath>
                </defs>

                {/* Realistic 3D molded puzzle thickness rim underneath piece */}
                <path
                  d={path}
                  transform={
                    item.active ? 'translate(0, 2.6)' : 'translate(0, 1.4)'
                  }
                  fill={item.active ? '#2C1B86' : '#C8C0F0'}
                />

                {/* Main interlocking jigsaw piece face */}
                <path
                  d={path}
                  fill={`url(#${item.active ? activeGradId : inactiveGradId})`}
                  stroke={item.active ? '#C6BBFA' : '#CEC6F6'}
                  strokeWidth={item.active ? '1.2' : '1.0'}
                  strokeLinejoin="round"
                />

                {/* Clipped glass shine, specular streak & inner bevel edge */}
                <g clipPath={`url(#${clipId})`}>
                  <rect
                    x="4"
                    y="12"
                    width="76"
                    height="36"
                    fill={`url(#${glossGradId})`}
                  />
                  {/* Subtle angled specular glass streak */}
                  <rect
                    x="48"
                    y="10"
                    width="12"
                    height="86"
                    transform="skewX(-18)"
                    fill={
                      item.active
                        ? 'rgba(226, 220, 255, 0.14)'
                        : 'rgba(138, 120, 238, 0.045)'
                    }
                  />
                  {/* Crisp inner white top-left highlight bevel */}
                  <path
                    d={path}
                    fill="none"
                    stroke={
                      item.active
                        ? 'rgba(255, 255, 255, 0.42)'
                        : 'rgba(255, 255, 255, 0.92)'
                    }
                    strokeWidth="2.2"
                    transform="translate(0.6, 0.9)"
                  />
                  {/* Subtle inner bottom-right depth shadow */}
                  <path
                    d={path}
                    fill="none"
                    stroke={
                      item.active
                        ? 'rgba(29, 16, 104, 0.34)'
                        : 'rgba(87, 66, 198, 0.10)'
                    }
                    strokeWidth="2.4"
                    transform="translate(-0.6, -1.0)"
                  />
                </g>
              </svg>

              {/* Icon & label centered strictly inside the safe zone */}
              <div
                className={`absolute inset-x-[6px] ${safeBoxClass} z-10 flex flex-col items-center justify-center gap-1 pointer-events-none transition-colors ${
                  item.active
                    ? 'text-white'
                    : 'text-slate-700 group-hover:text-[#38269C]'
                }`}
              >
                <span
                  className={`leading-none ${
                    item.active
                      ? 'drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)]'
                      : ''
                  }`}
                >
                  {item.icon}
                </span>
                <span
                  className={`text-[8.5px] font-extrabold tracking-[0.06em] uppercase leading-none whitespace-nowrap ${
                    item.active
                      ? 'drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)]'
                      : ''
                  }`}
                >
                  {item.label}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
};

export const NavIcons = {
  register: <TableProperties className="w-[17px] h-[17px]" />,
  inspect: <Gauge className="w-[17px] h-[17px]" />,
  alerts: <AlertTriangle className="w-[17px] h-[17px]" />,
  receipt: <PackagePlus className="w-[17px] h-[17px]" />,
  mount: <ArrowLeftRight className="w-[17px] h-[17px]" />,
  order: <ClipboardList className="w-[17px] h-[17px]" />,
  export: <Download className="w-[17px] h-[17px]" />,
};
