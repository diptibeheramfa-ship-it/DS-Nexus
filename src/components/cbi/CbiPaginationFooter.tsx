import React from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Layers, SlidersHorizontal } from "lucide-react";

interface CbiPaginationFooterProps {
  page: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  pageSizeOptions?: number[];
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  className?: string;
}

/**
 * Responsive pagination footer shared across CBI tables/lists.
 * Mobile (< sm) renders a compact single-line bar with icons and essential numbers;
 * Desktop (>= sm) preserves the full descriptive layout.
 */
export const CbiPaginationFooter: React.FC<CbiPaginationFooterProps> = ({
  page,
  totalPages,
  pageSize,
  totalItems,
  pageSizeOptions = [10, 25, 50, 100],
  onPageChange,
  onPageSizeChange,
  className = "",
}) => {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.max(1, Math.min(page, safeTotalPages));
  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);

  return (
    <div
      className={`shrink-0 px-3 py-2.5 sm:px-4 sm:py-3 bg-slate-50/75 border-t border-slate-200 text-xs text-slate-600 ${className}`}
    >
      {/* Mobile / PWA: Single-line icon + essential numbers bar */}
      <div className="flex sm:hidden items-center justify-between gap-2 w-full">
        <div
          className="inline-flex items-center gap-1.5 min-w-0 text-[11px] text-slate-500 whitespace-nowrap"
          aria-label={`Showing ${startItem} to ${endItem} of ${totalItems} entries`}
        >
          <Layers className="size-3.5 text-slate-400 shrink-0" />
          <span className="font-bold text-slate-800 tabular-nums">
            {totalItems === 0 ? "0" : `${startItem}–${endItem}`}
          </span>
          <span className="text-slate-400 tabular-nums">/ {totalItems}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative inline-flex items-center gap-1">
            <SlidersHorizontal className="size-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <div className="relative inline-flex items-center">
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                style={{
                  minHeight: "32px",
                  height: "32px",
                  backgroundColor: "transparent",
                  border: "none",
                  borderRadius: 0,
                  boxShadow: "none",
                  fontSize: "12px",
                }}
                className="compact-select appearance-none w-auto pl-0.5 pr-4 py-0 bg-transparent border-0 rounded-none shadow-none text-xs font-bold text-slate-800 focus:outline-none focus:ring-0 cursor-pointer tabular-nums"
              >
                {pageSizeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="size-3 text-slate-500 pointer-events-none absolute right-0 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous page"
              disabled={safePage <= 1}
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="px-1 text-xs font-bold text-slate-800 whitespace-nowrap tabular-nums">
              {safePage}/{safeTotalPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={safePage >= safeTotalPages}
              onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Desktop / Tablet Web (>= sm): Full descriptive footer */}
      <div className="hidden sm:flex items-center justify-between gap-3 w-full">
        <div>
          Showing <span className="font-bold text-slate-900">{startItem}</span> to{" "}
          <span className="font-bold text-slate-900">{endItem}</span> of{" "}
          <span className="font-bold text-slate-900">{totalItems}</span> entries
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 whitespace-nowrap">Rows per page:</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous page"
              disabled={safePage <= 1}
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="px-2 font-bold text-slate-800 whitespace-nowrap tabular-nums">
              {safePage} / {safeTotalPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={safePage >= safeTotalPages}
              onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CbiPaginationFooter;
