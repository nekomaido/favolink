import { useDialogFocus } from '@/hooks/useDialogFocus';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog.tsx';
import EditItemForm from '@/components/EditItem/EditItemForm.tsx';
import { observer } from 'mobx-react-lite';
import { useContext, useMemo } from 'react';
import { StoreContext } from '@/store/storeContext.ts';

export const EditItemDialog = observer(() => {
  const store = useContext(StoreContext);
  const item = useMemo(() => {
    return store.items.find((item) => item.id === store.modalOpenItemID);
  }, [store.items, store.modalOpenItemID]);

  const focusProps = useDialogFocus();
  return (
    <Dialog onOpenChange={store.setIsItemModalOpen} modal={true} open={store.isItemModalOpen}>
      <DialogContent
        {...focusProps}
        onOpenAutoFocus={(event) => {
          focusProps.onOpenAutoFocus();
          if (item && window.matchMedia('(pointer: coarse)').matches && event.target instanceof HTMLElement) {
            event.preventDefault();
            event.target.focus({ preventScroll: true });
          }
        }}
        aria-describedby={undefined}
        className="w-[100dvw] max-w-6xl rounded-none p-0 md:w-[95dvw] md:rounded-xl"
      >
        <DialogTitle className="sr-only">{item ? 'Edit Bookmark' : 'Create Bookmark'}</DialogTitle>
        <EditItemForm isCloseWindowOnSubmit={false} item={item} />
      </DialogContent>
    </Dialog>
  );
});
