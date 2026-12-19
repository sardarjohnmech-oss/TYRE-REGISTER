import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileText, Printer, RectangleHorizontal } from 'lucide-react';

export type PrintOrientation = 'landscape' | 'portrait';

interface PrintMenuButtonProps {
  onPrint: (orientation: PrintOrientation) => void;
  variant?: 'dashboard' | 'pill';
  label?: string;
}

export const PrintMenuButton: React.FC<PrintMenuButtonProps> = ({
  onPrint,
  variant = 'dashboard',
  label = 'PRINT',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (orientation: PrintOrientation) => {
    setOpen(false);
    onPrint(orientation);
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={
          variant === 'pill'
            ? 'soft-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#fafce8] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold tracking-wide text-slate-800 hover:bg-slate-50 transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Printer
          className={
            variant === 'pill'
              ? 'w-3.5 h-3.5 text-[#758A00]'
              : 'w-3.5 h-3.5 text-emerald-600'
          }
        />
        <span>{label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-xl border border-[#e7ecc4] py-1.5 z-50"
        >
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Select Print Orientation
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleSelect('landscape')}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[#F7FAE0] transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-[#E7F53D]/45 border border-[#dce87a] flex items-center justify-center shrink-0">
              <RectangleHorizontal className="w-4 h-4 text-slate-900" />
            </span>
            <div>
              <div className="text-xs font-bold text-slate-900">Landscape</div>
              <div className="text-[10px] text-slate-500">
                Wide side-by-side view
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleSelect('portrait')}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[#F7FAE0] transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-slate-800" />
            </span>
            <div>
              <div className="text-xs font-bold text-slate-900">Portrait</div>
              <div className="text-[10px] text-slate-500">
                Vertical stacked page
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};
