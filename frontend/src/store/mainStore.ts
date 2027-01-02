import { makeAutoObservable } from 'mobx';
import { toast } from 'sonner';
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
async function attempt<T>(job: () => Promise<T>) {
  try {
    return await job();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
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
  query = '';
  loaded = false;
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
  fetchItems = (query = this.query) =>
    attempt(async () => {
      this.query = query;
      const request = ++this.generation;
      const page = await client.fetchQuery({
        queryKey: ['page', query],
        staleTime: 0,
        queryFn: () => api<{ items: Item[]; total: number }>('bookmarks?' + query),
      });
      if (request !== this.generation) return;
      this.loaded = true;
      this.total = page.total;
      this.setItems(page.items.map(display));
    });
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
  archiveItems = (ids: number[], restore = false) =>
    attempt(async () => {
      await api('bookmarks/bulk', { action: restore ? 'restore' : 'archive', ids });
      await Promise.all([this.fetchItems(), this.fetchCounts()]);
      toast.success(restore ? 'Restored to library' : 'Archived');
      return true;
    });
  moveItems = (ids: number[], folder: number | null) =>
    attempt(async () => {
      await api('bookmarks/bulk', { action: 'move', ids, folder });
      await Promise.all([this.fetchItems(), this.fetchCounts()]);
      toast.success('Moved to ' + (this.folderPaths.get(folder) ?? 'Unorganized'));
      return true;
    });
  deleteItems = (ids: number[]) =>
    attempt(async () => {
      await api('bookmarks/bulk', { ids, action: 'delete' });
      return this.reload();
    });
  refetchItemsMetadata = (ids: number[]) =>
    attempt(async () => {
      for (const b of this.items.filter((b) => ids.includes(b.id))) {
        const data = await api<Pick<Item, 'title' | 'image' | 'description'>>('metadata', { url: b.url });
        await api('bookmarks/' + b.id, { ...payload(b), ...data, title: data.title || b.title }, 'PATCH');
      }
      return this.reload();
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
    attempt(async () => {
      const common = await resolveTagIds(newSelectedTagsAll);
      const updates = this.items
        .filter((b) => itemIds.includes(b.id))
        .map((b) => ({
          b,
          tags: [...new Set([...common, ...b.tags.filter((t) => newSelectedTagsSome.includes(t))])],
        }));
      if (updates.some(({ tags }) => tags.length > 50)) throw new Error('A bookmark can have up to 50 tags.');
      for (const { b, tags } of updates) {
        await api('bookmarks/' + b.id, { ...payload(b), tags }, 'PATCH');
      }
      return this.reload();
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
      if (refreshImage && data.image) await api('images/' + id, {}, 'DELETE');
      return this.reload();
    });
  checkSession = async () => {
    const me = await attempt(() => api<{ authenticated: boolean; setup: boolean }>('auth/me'));
    this.setAuthState(me?.setup ? 'setup' : me?.authenticated ? 'authenticated' : 'locked');
  };
  authenticate = (action: 'login' | 'setup' | 'change', values: LoginType) =>
    attempt(async () => {
      await api('auth/' + action, values);
      this.setAuthState('authenticated');
      return true;
    });
  setupPassword = (values: NewPasswordType) => this.authenticate('setup', values);
  login = (values: LoginType) => this.authenticate('login', values);
  updatePassword = (values: NewPasswordType & { current: string }) => this.authenticate('change', values);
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
    attempt(async () => ({ data: await api<Pick<Item, 'title' | 'description' | 'image'>>('metadata', { url }) }));
}

export const mainStore = new MainStore(preferencesStore);
