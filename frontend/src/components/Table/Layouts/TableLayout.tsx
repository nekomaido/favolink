import { BookmarkRow } from '@/components/LibraryDrag';
import { BookmarkCheckbox } from '../Controls/BookmarkCheckbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx';
import { flexRender } from '@tanstack/react-table';
import { cn } from '@/lib/utils.ts';

export const TableLayout = ({ table, rows, rowProps, selecting }) => {
  return (
    <Table className="w-full">
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {selecting && <TableHead className="w-9" aria-label="Selection" />}
            {headerGroup.headers.map((header) => {
              return (
                <TableHead key={header.id} className={header.column.columnDef.meta?.class || ''}>
                  {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <BookmarkRow
            as={TableRow}
            key={row.id}
            {...rowProps(row)}
            data-state={row.getIsSelected() && 'selected'}
            className="onhover-container"
          >
            {selecting && (
              <TableCell data-field="selection">
                <BookmarkCheckbox row={row} />
              </TableCell>
            )}
            {row.getVisibleCells().map((cell) => {
              const isPinned = cell.column.columnDef.meta?.isPinned ?? false;
              return (
                <TableCell
                  key={cell.id}
                  data-field={cell.column.id}
                  data-label={typeof cell.column.columnDef.header === 'string' ? cell.column.columnDef.header : undefined}
                  data-empty={!isPinned && !cell.getValue() ? '' : undefined}
                  className={cn(
                    'text-left align-middle break-normal whitespace-normal',
                    cell.column.columnDef.meta?.class || '',
                    isPinned && 'sticky right-0 z-10 bg-transparent'
                  )}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              );
            })}
          </BookmarkRow>
        ))}
      </TableBody>
    </Table>
  );
};
