import { useState, useContext } from 'react';
import { observer } from 'mobx-react-lite';
import { X, Check, Trash2, Tag, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EditableName } from '../EditableName';
import { StoreContext } from '@/store/storeContext';
import { useItemListState } from '@/hooks/useItemListState';

export const TagFilter = observer(() => {
  const store = useContext(StoreContext);
  const { tags, untagged, setTags, toggleTag } = useItemListState();
  const [manage, setManage] = useState(false);
  const [edit, setEdit] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const create = async () => {
    setCreating(true);
    const saved = await store.createTag();
    setCreating(false);
    if (saved) setEdit(saved.id);
  };
  const active = tags.length > 0 || untagged;
  const itemClass =
    'inline-flex max-w-full items-center gap-1.5 rounded-full border bg-sidebar px-2.5 py-1 text-xs hover:bg-sidebar-accent aria-pressed:bg-sidebar-primary aria-pressed:text-sidebar-primary-foreground disabled:opacity-50';
  return (
    <section aria-label="Tags" className="mx-2 flex max-h-[38%] shrink-0 flex-col gap-1 border-t pt-2 pb-3">
      <div className="text-muted-foreground flex items-center gap-0.5 pl-2">
        <h2 className="mr-auto text-xs font-semibold tracking-wide uppercase">Tags</h2>
        {active && !manage && (
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setTags([])}>
            Clear
          </Button>
        )}
        {!manage && (
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            disabled={creating}
            aria-label="Add tag"
            title="Add tag"
            onClick={create}
          >
            <Plus />
          </Button>
        )}
        <Button
          aria-label={manage ? 'Done' : 'Delete tags'}
          title={manage ? 'Done' : 'Delete tags'}
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={() => {
            setEdit(null);
            setManage(!manage);
          }}
        >
          {manage ? <Check /> : <Trash2 />}
        </Button>
      </div>
      <div className="flex min-h-0 flex-wrap items-center gap-1.5 overflow-y-auto overscroll-contain px-1.5 py-1 text-sm">
        {!manage && (
          <button className={itemClass} aria-pressed={untagged} onClick={() => setTags(untagged ? [] : 'none')}>
            {untagged ? <Check className="size-3" /> : <Tag className="size-3" />}
            Untagged<span className="tabular-nums opacity-65">{store.counts.untagged}</span>
          </button>
        )}
        {store.tagsArray.map((t) =>
          manage ? (
            <div
              key={t.id}
              className="inline-flex max-w-full items-center gap-0.5 rounded-full border pl-2.5 pr-1 text-xs"
            >
              <span className="min-w-0 truncate">#{t.title}</span>
              <ConfirmDialog
                title={`Delete #${t.title}?`}
                description="This removes the tag from all bookmarks. Your bookmarks will stay in your library."
                action="Delete tag"
                onConfirm={async () => {
                  if ((await store.onDeleteTag(t.id)) && tags.includes(t.id)) toggleTag(t.id);
                }}
              >
                <Button variant="ghost" size="icon-xs" aria-label={'Delete ' + t.title}>
                  <Trash2 />
                </Button>
              </ConfirmDialog>
            </div>
          ) : (
            <EditableName
              key={t.id}
              name={t.title}
              kind="Tag"
              editing={edit === t.id}
              onActivate={() => toggleTag(t.id)}
              onEdit={() => setEdit(t.id)}
              onClose={() => setEdit(null)}
              onSave={(title) => store.renameTag(t.id, title)}
            >
              <button
                aria-label={'#' + t.title}
                aria-pressed={tags.includes(t.id)}
                disabled={tags.length >= 50 && !tags.includes(t.id)}
                className={itemClass}
              >
                {tags.includes(t.id) && <Check className="size-3 shrink-0" />}
                <span className="truncate">#{t.title}</span>
                <span className="tabular-nums opacity-65">{store.counts.byTag[t.id] ?? 0}</span>
              </button>
            </EditableName>
          )
        )}
      </div>
    </section>
  );
});

export const ActiveFilters = observer(() => {
  const store = useContext(StoreContext);
  const { tags, untagged, setTags, toggleTag } = useItemListState();
  if (!tags.length && !untagged) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-xs">
      {tags.length > 1 && <span className="text-muted-foreground">Match all</span>}
      {(untagged ? [0] : tags).map((id) => (
        <button
          key={id}
          onClick={() => (id ? toggleTag(id) : setTags([]))}
          className="bg-muted inline-flex min-w-0 items-center gap-2 rounded-full px-2.5 py-1"
        >
          <span className="truncate">{id ? '#' + (store.tags[id]?.title ?? 'Unknown tag') : 'Untagged'}</span>
          <X className="size-3 shrink-0" />
        </button>
      ))}
      <button className="text-muted-foreground hover:text-foreground ml-auto" onClick={() => setTags([])}>
        Clear filters
      </button>
    </div>
  );
});
