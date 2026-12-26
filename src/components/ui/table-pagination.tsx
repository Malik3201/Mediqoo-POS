"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function useClientPagination<T>(
  items: T[],
  initialPageSize = 15,
  resetDeps: readonly unknown[] = []
) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const depKey = resetDeps.map((d) => String(d ?? "")).join("|");

  useEffect(() => {
    setPage(1);
  }, [depKey, pageSize]);

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  return {
    pageItems,
    page: safePage,
    pageSize,
    totalItems: items.length,
    setPage,
    setPageSize,
  };
}

export interface TablePaginationProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
}

export function TablePagination({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  itemLabel = "records",
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  // Build compact page number window (up to 5 page buttons)
  const pages: number[] = [];
  const half = 2;
  let from = Math.max(1, safePage - half);
  let to = Math.min(totalPages, from + 4);
  from = Math.max(1, to - 4);
  for (let i = from; i <= to; i++) pages.push(i);

  if (totalItems === 0) return null;

  return (
    <div className="flex flex-col gap-2.5 border-t border-border/80 bg-muted/25 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-4">
      <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
        <span>
          Showing <strong className="font-semibold text-foreground">{startIdx}</strong>–
          <strong className="font-semibold text-foreground">{endIdx}</strong> of{" "}
          <strong className="font-semibold text-foreground">{totalItems.toLocaleString()}</strong>{" "}
          {itemLabel}
        </span>
        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5 sm:ml-2">
            <span className="text-[11px]">Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-7 rounded-lg border border-input bg-card px-2 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-7 w-7 rounded-lg"
          disabled={safePage <= 1}
          onClick={() => onPageChange(1)}
          title="First page"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-7 w-7 rounded-lg"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          title="Previous page"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>

        {pages.map((p) => (
          <Button
            key={p}
            type="button"
            variant={p === safePage ? "default" : "outline"}
            size="sm"
            className={`h-7 min-w-7 rounded-lg px-2 text-xs font-semibold ${
              p === safePage ? "bg-[#EA580C] text-white hover:bg-[#C2410C]" : ""
            }`}
            onClick={() => onPageChange(p)}
          >
            {p}
          </Button>
        ))}

        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-7 w-7 rounded-lg"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          title="Next page"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-7 w-7 rounded-lg"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(totalPages)}
          title="Last page"
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
