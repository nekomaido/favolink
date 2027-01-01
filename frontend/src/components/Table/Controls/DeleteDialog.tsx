import { ConfirmDialog } from '@/components/ConfirmDialog';

type DeleteDialogProps = Pick<React.ComponentProps<typeof ConfirmDialog>, 'onConfirm' | 'children' | 'open' | 'onOpenChange'> & {
  itemsCount: number;
};

export const DeleteDialog = ({ itemsCount, ...dialogProps }: DeleteDialogProps) => {
  return (
    <ConfirmDialog
      {...dialogProps}
      title={itemsCount === 1 ? 'Delete item?' : `Delete ${itemsCount} items?`}
      description={`This action cannot be undone. The ${itemsCount === 1 ? 'item' : 'items'} will be permanently deleted.`}
      action="Delete"
    />
  );
};
