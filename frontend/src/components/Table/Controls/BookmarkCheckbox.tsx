import type { Row } from '@tanstack/react-table';
import { Checkbox } from '@/components/ui/checkbox';
import type { ItemType } from '@/lib/types';
import { cn } from '@/lib/utils';

export function BookmarkCheckbox({ row, className }: { row: Row<ItemType>; className?: string }) {
  return (
    <Checkbox
      aria-label={`Select ${row.original.title || row.original.url}`}
      checked={row.getIsSelected()}
      onCheckedChange={(checked) => row.toggleSelected(checked === true)}
      className={cn('size-5 border-foreground/50 bg-background shadow-sm dark:bg-background', className)}
    />
  );
}
