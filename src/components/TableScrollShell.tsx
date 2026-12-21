import React, { useEffect, useRef, useState } from 'react';

interface TableScrollShellProps {
  children: React.ReactNode;
}

/**
 * Wraps wide data tables with an always-visible sticky bottom horizontal scrollbar
 * that stays pinned to the bottom edge of the viewport on both mobile and desktop
 * and syncs bidirectionally with native table scrolling/swiping.
 */
export const TableScrollShell: React.FC<TableScrollShellProps> = ({
  children,
}) => {
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const barScrollRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef<'table' | 'bar' | null>(null);
  const [contentWidth, setContentWidth] = useState(0);
  const [hasOverflow, setHasOverflow] = useState(false);

  useEffect(() => {
    const tableEl = tableScrollRef.current;
    if (!tableEl) return;

    const measure = () => {
      const sw = tableEl.scrollWidth;
      const cw = tableEl.clientWidth;
      setContentWidth(sw);
      setHasOverflow(sw > cw + 1);
      const barEl = barScrollRef.current;
      if (barEl && syncingRef.current !== 'bar') {
        barEl.scrollLeft = tableEl.scrollLeft;
      }
    };

    measure();

    const ro = new ResizeObserver(measure);
    ro.observe(tableEl);
    if (tableEl.firstElementChild) {
      ro.observe(tableEl.firstElementChild);
    }

    const mo = new MutationObserver(() => {
      requestAnimationFrame(measure);
    });
    mo.observe(tableEl, {
      childList: true,
      subtree: true,
      attributes: false,
    });

    window.addEventListener('resize', measure);

    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const handleTableScroll = () => {
    const tableEl = tableScrollRef.current;
    const barEl = barScrollRef.current;
    if (!tableEl || !barEl) return;
    if (syncingRef.current === 'bar') return;
    syncingRef.current = 'table';
    barEl.scrollLeft = tableEl.scrollLeft;
    requestAnimationFrame(() => {
      if (syncingRef.current === 'table') {
        syncingRef.current = null;
      }
    });
  };

  const handleBarScroll = () => {
    const tableEl = tableScrollRef.current;
    const barEl = barScrollRef.current;
    if (!tableEl || !barEl) return;
    if (syncingRef.current === 'table') return;
    syncingRef.current = 'bar';
    tableEl.scrollLeft = barEl.scrollLeft;
    requestAnimationFrame(() => {
      if (syncingRef.current === 'bar') {
        syncingRef.current = null;
      }
    });
  };

  return (
    <>
      <div
        ref={tableScrollRef}
        onScroll={handleTableScroll}
        className="overflow-auto matrix-scroll matrix-scroll-inner flex-1 min-h-[340px]"
      >
        {children}
      </div>

      {/* Always-visible sticky bottom horizontal scrollbar */}
      <div
        className={`no-print sticky bottom-0 z-30 shrink-0 rounded-b-[22px] border-t border-[#D6CFF8] bg-[#F6F5FE]/95 backdrop-blur-xs px-2 py-1 shadow-[0_-4px_12px_-4px_rgba(87,66,198,0.12)] ${
          hasOverflow ? 'block' : 'hidden'
        }`}
      >
        <div
          ref={barScrollRef}
          onScroll={handleBarScroll}
          aria-label="Horizontal table scroll"
          className="overflow-x-auto overflow-y-hidden matrix-scroll-bar"
        >
          <div style={{ width: `${contentWidth}px`, height: '1px' }} />
        </div>
      </div>
    </>
  );
};
