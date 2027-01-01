import { useContext } from 'react';
import { observer } from 'mobx-react-lite';
import { StoreContext } from '@/store/storeContext';
import { useItemListState } from '@/hooks/useItemListState';

export const TagBadge = observer(({ tagID }: { tagID: number }) => {
  const store = useContext(StoreContext);
  const { toggleTag, tags } = useItemListState();
  const tag = store.tags[tagID];
  if (!tag) return null;
  return (
    <button
      type="button"
      aria-pressed={tags.includes(tagID)}
      onClick={() => toggleTag(tagID)}
      className="bg-muted hover:bg-accent text-muted-foreground hover:text-foreground aria-pressed:bg-sidebar-primary aria-pressed:text-sidebar-primary-foreground rounded-full px-2.5 py-0.5 text-xs font-medium wrap-anywhere"
    >
      #{tag.title}
    </button>
  );
});
