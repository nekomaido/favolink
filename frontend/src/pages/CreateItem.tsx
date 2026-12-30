import EditItemForm from '@/components/EditItem/EditItemForm.tsx';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';

export const CreateItem = observer(() => {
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

  return <EditItemForm isCloseWindowOnSubmit={true} item={null} predefinedValues={urlParams} />;
});
