import { flexRender, type Table as DataTable } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ItemType } from '@/lib/types';

export function OverviewResults({
  table,
  loading,
  loadError,
  refreshing,
  onRetry,
  selectedCount,
  matchCount,
  allMatchingSelected,
  selectAllMatching,
}: {
  table: DataTable<ItemType>;
  loading: boolean;
  loadError: string;
  refreshing: boolean;
  onRetry: () => void;
  selectedCount: number;
  matchCount: number;
  allMatchingSelected: boolean;
  selectAllMatching: () => void;
}) {
  return (
    <>
      {/* Banner to select all rows across pages */}
      {table.getIsAllPageRowsSelected() && matchCount > table.getRowModel().rows.length && (
        <div className="bg-muted/60 flex items-center justify-between rounded-md border px-3 py-1.5 text-xs">
          <span>
            {allMatchingSelected
              ? `All ${matchCount} matching bookmarks are selected.`
              : `All ${table.getRowModel().rows.length} bookmarks on this page are selected.`}
          </span>
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={selectAllMatching}>
            {allMatchingSelected ? 'Clear selection' : `Select all ${matchCount} matching`}
          </Button>
        </div>
      )}

      {/* Data Table */}
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border [&>[data-slot=table-container]]:overflow-visible">
        <Table>
          <TableHeader className="bg-muted/90 sticky top-0 z-10 backdrop-blur-sm">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={
                      header.id === 'select'
                        ? 'w-10'
                        : header.id === 'actions'
                          ? 'bg-muted sticky right-0 z-20 w-10 border-l sm:static sm:border-l-0 sm:bg-transparent'
                          : undefined
                    }
                  >
                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <TableRow key={i}>
                  {table.getVisibleLeafColumns().map((column) => (
                    <TableCell key={column.id}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : loadError ? (
              <TableRow>
                <TableCell colSpan={table.getVisibleLeafColumns().length} className="h-32 text-center whitespace-normal">
                  <p role="alert">Could not load bookmarks. {loadError}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={onRetry}
                    disabled={refreshing}
                  >
                    Retry
                  </Button>
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={table.getVisibleLeafColumns().length} className="text-muted-foreground h-32 text-center text-sm">
                  No bookmarks match your filters.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() && 'selected'}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={
                        cell.column.id === 'actions'
                          ? 'bg-background sticky right-0 z-[1] border-l sm:static sm:border-l-0 sm:bg-transparent'
                          : undefined
                      }
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-muted-foreground tabular-nums">
          {selectedCount} of {matchCount} row(s) selected.
        </div>
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-4">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground hidden sm:inline">Rows per page</span>
            <Select
              value={String(table.getState().pagination.pageSize)}
              onValueChange={(value) => table.setPageSize(Number(value))}
            >
              <SelectTrigger className="h-8 w-16 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent side="top">
                {[10, 25, 50, 100].map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="tabular-nums">
            Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="First page"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.setPageIndex(0)}
            >
              <ChevronsLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Last page"
              disabled={!table.getCanNextPage()}
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            >
              <ChevronsRight className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
