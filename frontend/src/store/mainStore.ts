import { makeAutoObservable, runInAction } from 'mobx';
import { toast, type ExternalToast } from 'sonner';
import { api, client } from '../../../src/api';
import { importData, exportData } from '../../../src/transfer';
import { resolveTagIds } from '../../../src/tags';
import { type Tag, type Folder, type Item } from '../../../shared';
const display = (b: Item): ItemType => ({
  ...b,
  comments: b.notes,
  created_at: new Date(b.created).toLocaleString(),
  updated_at: new Date(b.updated).toLocaleString(),
});
const payload = (b: ItemType) => ({ ...b, notes: b.comments || '' });
const draftPayload = async (b: ItemDraft) => payload({ ...b, tags: await resolveTagIds(b.tags ?? []) });
async function attempt<T>(job: () => Promise<T>, errorToast?: ExternalToast) {
  try {
    return await job();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e), errorToast);
    return null;
  }
}
import {
  ItemDraft,
  TagChoice,
  ItemType,
  LoginType,
  NewPasswordType,
} from '@/lib/types.ts';

import { preferencesStore } from './preferencesStore.ts';

function untitled(items: { title: string }[]) {
  const names = new Set(items.map((item) => item.title.toLowerCase()));
  let title = 'Untitled';
  for (let n = 2; names.has(title.toLowerCase()); n++) title = 'Untitled ' + n;
  return title;
}

class MainStore {
  prefStore: typeof preferencesStore;
  items: ItemType[] = [];
  tags: Record<number, Tag> = {};
  folders: Folder[] = [];
  get folderById() {
    return new Map(this.folders.map((f) => [f.id, f]));
  }
  get tagsArray() {
    return Object.values(this.tags).sort((a, b) => a.title.localeCompare(b.title));
  }
  get folderChildren() {
    const children = new Map<number | null, Folder[]>();
    for (const f of this.folders) {
      if (!children.has(f.parent)) children.set(f.parent, []);
      children.get(f.parent).push(f);
    }
    for (const list of children.values()) list.sort((a, b) => a.title.localeCompare(b.title));
    return children;
  }
  get folderPaths() {
    const children = this.folderChildren;
    const paths = new Map<number, string>();
    const walk = (parent: number | null, prefix: string) => {
      for (const f of children.get(parent) || []) {
        const path = prefix + f.title;
        paths.set(f.id, path);
        walk(f.id, path + ' / ');
      }
    };
    walk(null, '');
    return paths;
  }
  authState: 'loading' | 'setup' | 'locked' | 'authenticated' = 'loading';
  isSettingsModalOpen: boolean = false;
  preSelectedItemSettingsModal: string | null = null;
  isItemModalOpen: boolean = false;
  modalOpenItemID: number | null = null;

  constructor(prefStore) {
    this.prefStore = prefStore;
    makeAutoObservable(this); // Makes state observable and actions transactional
  }

  setAuthState = (state: MainStore['authState']) => {
    this.authState = state;
  };
  setItems = (val: ItemType[]) => {
    this.items = val;
  };
  openItemEditModal = (itemID: number) => {
    this.isItemModalOpen = true;
    this.modalOpenItemID = itemID;
  };
  openItemCreateModal = () => {
    this.isItemModalOpen = true;
    this.modalOpenItemID = null;
  };
  closeModal = () => {
    this.isItemModalOpen = false;
    this.modalOpenItemID = null;
  };
  setIsItemModalOpen = (val: boolean) => {
    this.isItemModalOpen = val;
  };
  setIsSettingsModalOpen = (val: boolean) => {
    this.isSettingsModalOpen = val;
  };
  setPreSelectedItemSettingsModal = (val: string) => {
    this.preSelectedItemSettingsModal = val;
  };
  total = 0;
  counts = {
    all: 0,
    archived: 0,
    unorganized: 0,
    untagged: 0,
    byTag: {} as Record<number, number>,
    byFolder: {} as Record<number, number>,
  };
  // A null query loads the full library for Overview.
  query: string | null = '';
  loaded = false;
  loadingBookmarks = false;
  bookmarkLoadError = '';
  generation = 0;
  fetchTags = () =>
    attempt(async () => {
      const rows = await api<Tag[]>('tags');
      this.tags = Object.fromEntries(rows.map((t) => [t.id, t]));
    });
  fetchFolders = () =>
    attempt(async () => {
      this.folders = await api<Folder[]>('folders');
    });
  fetchItems = async (query = this.query) => {
    const request = ++this.generation;
    if ((query === null) !== (this.query === null)) {
      this.loaded = false;
      this.total = 0;
      this.bookmarkLoadError = '';
      this.setItems([]);
    }
    this.query = query;
    this.loadingBookmarks = true;
    try {
      const page = query === null
        ? await this.fetchOverviewItems(request)
        : await client.fetchQuery({
            queryKey: ['page', query],
            staleTime: 0,
            queryFn: () => api<{ items: Item[]; total: number }>('bookmarks?' + query),
          });
      if (!page || request !== this.generation) return;
      runInAction(() => {
        this.loaded = true;
        this.bookmarkLoadError = '';
        this.total = page.total;
        this.setItems(page.items.map(display));
      });
    } catch (error) {
      if (request !== this.generation) return;
      const message = error instanceof Error ? error.message : String(error);
      if (query === null) runInAction(() => { this.bookmarkLoadError = message; });
      else toast.error(message);
    } finally {
      if (request === this.generation) runInAction(() => { this.loadingBookmarks = false; });
    }
  };
  private async fetchOverviewItems(request: number) {
    const items: Item[] = [];
    while (request === this.generation) {
      const page = await api<{ items: Item[]; total: number }>(
        'bookmarks?scope=all&sort=newest&limit=100&offset=' + items.length
      );
      items.push(...page.items);
      if (!page.items.length || items.length >= page.total) return { items, total: items.length };
    }
  }
  fetchCounts = () =>
    attempt(async () => {
      this.counts = await api<typeof this.counts>('counts');
    });
  reload = async (broadcast = true) => {
    await Promise.all([this.fetchItems(), this.fetchCounts(), this.fetchTags(), this.fetchFolders()]);
    if (broadcast) this.notifySync();
    return true;
  };
  notifySync = () => {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      const channel = new BroadcastChannel('favolink-sync');
      channel.postMessage('sync');
      channel.close();
    } catch {
      /* empty */
    }
  };
  createTag = () =>
    attempt(async () => {
      const saved = await api<Tag>('tags', { title: untitled(this.tagsArray) });
      this.tags[saved.id] = saved;
      this.notifySync();
      return saved;
    });
  onDeleteTag = (id: number) =>
    attempt(async () => {
      await api('tags/' + id, {}, 'DELETE');
      return this.reload();
    });
  renameTag = (id: number, title: string) =>
    attempt(async () => {
      const saved = await api<Tag>('tags/' + id, { title }, 'PATCH');
      this.tags[id] = saved;
      this.notifySync();
      return true;
    });
  createFolder = (parent: number | null) =>
    this.saveFolder({ title: untitled(this.folderChildren.get(parent) ?? []), parent });
  setFolderStyle = <K extends 'color' | 'icon'>(id: number, field: K, value: Folder[K]) =>
    attempt(async () => {
      await api('folders/' + id + '/' + field, { [field]: value }, 'PATCH');
      const folder = this.folderById.get(id);
      if (folder) folder[field] = value;
      this.notifySync();
    });
  saveFolder = (data: Omit<Folder, 'id'>, id?: number) =>
    attempt(async () => {
      const saved = await api<Folder>(id ? 'folders/' + id : 'folders', data, id ? 'PATCH' : 'POST');
      const previous = this.folders.find((f) => f.id === saved.id);
      this.folders = [...this.folders.filter((f) => f.id !== saved.id), saved];
      if (previous && previous.parent !== saved.parent) await this.fetchItems();
      this.notifySync();
      return saved;
    });
  deleteFolder = (id: number) =>
    attempt(async () => {
      await api('folders/' + id, {}, 'DELETE');
      return this.reload();
    });
  private changeBookmarks = (change: () => Promise<void>) =>
    attempt(
      async () => {
        try {
          await change();
        } finally {
          await this.reload();
        }
        return true;
      },
      { position: 'top-center' }
    );
  private bulkBookmarks = (action: 'archive' | 'restore' | 'move' | 'delete', ids: number[], folder?: number | null) =>
    this.changeBookmarks(async () => {
      let completed = 0;
      try {
        while (completed < ids.length) {
          const batch = ids.slice(completed, completed + 100);
          await api('bookmarks/bulk', { action, ids: batch, folder });
          completed += batch.length;
        }
      } catch (error) {
        if (!completed) throw error;
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Updated ${completed} of ${ids.length} bookmarks. ${message}`, { cause: error });
      }
    });
  archiveItems = async (ids: number[], restore = false) => {
    const result = await this.bulkBookmarks(restore ? 'restore' : 'archive', ids);
    if (result) toast.success(restore ? 'Restored to library' : 'Archived');
    return result;
  };
  moveItems = async (ids: number[], folder: number | null) => {
    const result = await this.bulkBookmarks('move', ids, folder);
    if (result) toast.success('Moved to ' + (this.folderPaths.get(folder) ?? 'Unorganized'));
    return result;
  };
  deleteItems = (ids: number[]) => this.bulkBookmarks('delete', ids);
  refetchItemsMetadata = (ids: number[]) =>
    this.changeBookmarks(async () => {
      const selected = new Set(ids);
      for (const b of this.items.filter((b) => selected.has(b.id))) {
        const data = await api<Pick<Item, 'title' | 'image' | 'description' | 'favicon'>>('metadata', { url: b.url });
        await api('bookmarks/' + b.id, { ...payload(b), ...data, title: data.title || b.title }, 'PATCH');
      }
    });
  updateItemsTags = ({
    itemIds,
    newSelectedTagsAll,
    newSelectedTagsSome,
  }: {
    itemIds: number[];
    newSelectedTagsAll: TagChoice[];
    newSelectedTagsSome: number[];
  }) =>
    this.changeBookmarks(async () => {
      const common = await resolveTagIds(newSelectedTagsAll);
      const selected = new Set(itemIds);
      const partial = new Set(newSelectedTagsSome);
      const updates = this.items
        .filter((b) => selected.has(b.id))
        .map((b) => ({
          b,
          tags: [...new Set([...common, ...b.tags.filter((t) => partial.has(t))])],
        }));
      if (updates.some(({ tags }) => tags.length > 50)) throw new Error('A bookmark can have up to 50 tags.');
      for (const { b, tags } of updates) {
        await api('bookmarks/' + b.id, { ...payload(b), tags }, 'PATCH');
      }
    });
  createItem = (data: ItemDraft, skip = false) =>
    attempt(async () => {
      await api('bookmarks', await draftPayload(data));
      if (!skip) toast.success('Bookmark saved');
      return this.reload();
    });
  updateItem = (data: ItemDraft, id: number, refreshImage: boolean) =>
    attempt(async () => {
      await api('bookmarks/' + id, await draftPayload(data), 'PATCH');
      if (refreshImage && (data.image || data.favicon)) await api('images/' + id, {}, 'DELETE');
      return this.reload();
    });
  checkSession = async () => {
    const me = await attempt(() => api<{ authenticated: boolean; setup: boolean }>('auth/me'));
    this.setAuthState(me?.setup ? 'setup' : me?.authenticated ? 'authenticated' : 'locked');
  };
  private authenticate = async (action: 'login' | 'setup' | 'change', values: LoginType) => {
    await api('auth/' + action, values);
    this.setAuthState('authenticated');
    return true;
  };
  setupPassword = (values: NewPasswordType) => attempt(() => this.authenticate('setup', values));
  login = (values: LoginType) => this.authenticate('login', values);
  updatePassword = (values: NewPasswordType & { current: string }) => attempt(() => this.authenticate('change', values));
  logOut = () =>
    attempt(async () => {
      await api('auth/logout', {});
      client.clear();
      location.assign('/login');
    });
  importBookmarks = (file: File) =>
    attempt(async () => {
      let report = '';
      await importData(file, await api<Tag[]>('tags'), (text) => (report = text));
      toast.success(report);
      this.setIsSettingsModalOpen(false);
      return this.reload();
    });
  exportBookmarks = (format: string) =>
    attempt(async () => exportData(await api<Tag[]>('tags'), await api<Folder[]>('folders'), format));
  fetchUrlMetadata = (url: string) =>
    attempt(async () => ({
      data: await api<Pick<Item, 'title' | 'description' | 'image' | 'favicon'>>('metadata', { url }),
    }));
}

export const mainStore = new MainStore(preferencesStore);
