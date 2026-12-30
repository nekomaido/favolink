import { ConfirmDialog } from '@/components/ConfirmDialog';

export const DeleteDialog = ({ onConfirm, itemsCount, children }) => {
  return (
    <ConfirmDialog
      title={itemsCount === 1 ? 'Delete item?' : `Delete ${itemsCount} items?`}
      description={`This action cannot be undone. The ${itemsCount === 1 ? 'item' : 'items'} will be permanently deleted.`}
      action="Delete"
      onConfirm={onConfirm}
    >
      {children}
    </ConfirmDialog>
  );
};
