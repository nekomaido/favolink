import { useState, useContext } from 'react';
import { observer } from 'mobx-react-lite';
import { Settings2, X, Check, Pencil, Trash2, Tag, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { TagsInput, TagsInputInput } from '@/components/ui/tags-input';
import { StoreContext } from '@/store/storeContext';
import { useItemListState } from '@/hooks/useItemListState';

const addTagPill = 'inline-flex h-6.5 w-20 shrink-0 items-center gap-1 rounded-full border border-dotted text-xs';

function AddTag({ onCreate }: { onCreate: (titles: string[]) => Promise<boolean | null> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (values: string[]) => {
    const titles = values.map((value) => value.trim().replace(/^#/, '').trim()).filter(Boolean);
    if (busy || !titles.length) return;
    setBusy(true);
    if (await onCreate(titles)) setDraft('');
    setBusy(false);
  };
  if (!editing) {
    return (
      <button
        className={`${addTagPill} text-muted-foreground hover:text-foreground hover:bg-sidebar-accent border-muted-foreground/60 justify-center`}
        onClick={() => setEditing(true)}
      >
        <Plus className="size-3" /> Add tag
      </button>
    );
  }
  return (
    <TagsInput
      className={`${addTagPill} border-ring flex-row pl-2`}
      value={[]}
      onValueChange={save}
      addOnPaste
      max={50}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.stopPropagation();
          setDraft('');
          setEditing(false);
        }
      }}
    >
      <TagsInputInput
        autoFocus
        aria-label="New tag"
        placeholder="# Tag name"
        className="h-6 min-w-0"
        value={draft}
        readOnly={busy}
        maxLength={100}
        onChange={(event) => setDraft(event.target.value)}
      />
      {draft.trim() && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="rounded-full"
          aria-label="Create tag"
          disabled={busy}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => save([draft])}
        >
          <Check />
        </Button>
      )}
    </TagsInput>
  );
}

export const TagFilter = observer(() => {
  const store = useContext(StoreContext);
  const { tags, untagged, setTags, toggleTag } = useItemListState();
  const [manage, setManage] = useState(false);
  const [edit, setEdit] = useState<number | null>(null);
  const [name, setName] = useState('');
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
        <Button
          aria-label={manage ? 'Done' : 'Manage tags'}
          title={manage ? 'Done' : 'Manage tags'}
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={() => {
            setEdit(null);
            setManage(!manage);
          }}
        >
          {manage ? <Check /> : <Settings2 />}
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
              className={
                edit === t.id
                  ? 'w-full'
                  : 'inline-flex max-w-full items-center gap-0.5 rounded-full border pl-2.5 pr-1 text-xs'
              }
            >
              {edit === t.id ? (
                <form
                  className="flex gap-1"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await store.renameTag(t.id, name)) setEdit(null);
                  }}
                >
                  <Input autoFocus required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
                  <Button size="sm">Save</Button>
                </form>
              ) : (
                <>
                  <span className="min-w-0 truncate">#{t.title}</span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={'Rename ' + t.title}
                    onClick={() => {
                      setEdit(t.id);
                      setName(t.title);
                    }}
                  >
                    <Pencil />
                  </Button>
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
                </>
              )}
            </div>
          ) : (
            <button
              key={t.id}
              aria-label={'#' + t.title}
              aria-pressed={tags.includes(t.id)}
              disabled={tags.length >= 50 && !tags.includes(t.id)}
              className={itemClass}
              onClick={() => toggleTag(t.id)}
            >
              {tags.includes(t.id) && <Check className="size-3 shrink-0" />}
              <span className="truncate">#{t.title}</span>
              <span className="tabular-nums opacity-65">{store.counts.byTag[t.id] ?? 0}</span>
            </button>
          )
        )}
        <AddTag onCreate={store.createTags} />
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
