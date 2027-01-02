import EditItemForm from '@/components/EditItem/EditItemForm.tsx';
import { observer } from 'mobx-react-lite';
import { useContext, useEffect, useMemo, useState } from 'react';
import { StoreContext } from '@/store/storeContext.ts';
import { Spinner } from '@/components/ui/spinner.tsx';
import { NotFound } from '@/layouts/NotFound.tsx';
import { useParams, useSearchParams } from 'react-router-dom';

export const EditItem = () => {
  const { itemID } = useParams();
  return <EditBookmark key={itemID} itemID={Number(itemID)} />;
};

const EditBookmark = observer(({ itemID }: { itemID: number }) => {
  const store = useContext(StoreContext);
  const [isLoading, setIsLoading] = useState(true);
  const [searchParams] = useSearchParams();

  useEffect(() => {
    let active = true;
    void Promise.all([store.fetchItems('id=' + itemID), store.fetchTags(), store.fetchFolders()]).then(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [itemID, store]);

  const item = useMemo(() => {
    return store.items.find((item) => item.id === itemID);
  }, [store.items, itemID]);

  const showBackButton = useMemo(() => Boolean(searchParams.get('show-back')), [searchParams]);

  if (isLoading) {
    return (
      <div className="bg-background flex h-full min-h-screen w-full flex-col items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  }

  if (!item) {
    return (
      <NotFound>
        <h1>Item Not Found</h1>
        <p>The item you are looking for does not exist.</p>
      </NotFound>
    );
  }

  return <EditItemForm isCloseWindowOnSubmit={true} item={item} showBackButton={showBackButton} />;
});
