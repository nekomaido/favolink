import { StoreContext } from '@/store/storeContext';
import { useContext, useEffect, useMemo, useState } from 'react';
import Loading from '@/layouts/Loading';
import EditItemForm from '@/components/EditItem/EditItemForm.tsx';
import { observer } from 'mobx-react-lite';
import { useLocation } from 'react-router-dom';

export const CreateItem = observer(() => {
  const store = useContext(StoreContext);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void Promise.all([store.fetchFolders(), store.fetchTags()]).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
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
      favicon: fields.get('favicon') || '',
    };
  }, [params]);

  if (!ready) return <Loading />;
  return <EditItemForm key={JSON.stringify(urlParams)} isCloseWindowOnSubmit item={null} predefinedValues={urlParams} />;
});
