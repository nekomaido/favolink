import { StoreContext } from '@/store/storeContext';
import { useContext, useEffect, useState } from 'react';
import Loading from '@/layouts/Loading';
import EditItemForm from '@/components/EditItem/EditItemForm.tsx';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';

export const CreateItem = observer(() => {
  const store = useContext(StoreContext);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.all([store.fetchFolders(), store.fetchTags()]).then(() => setReady(true));
  }, [store]);
  const { search, hash } = useLocation();
  const params = hash.startsWith('#clip=') ? hash.slice(6) : search;
  const urlParams = useMemo(() => {
    // URLSearchParams already decodes each field. Preserve escapes in the bookmarked URL.
    const fields = new URLSearchParams(params);
    return {
      url: fields.get('url') || '',
      title: fields.get('title') || '',
      description: fields.get('description') || '',
      image: fields.get('image') || '',
    };
  }, [params]);

  if (!ready) return <Loading />;
  return <EditItemForm isCloseWindowOnSubmit={true} item={null} predefinedValues={urlParams} />;
});
