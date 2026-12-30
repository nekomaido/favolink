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
  CreateUserType,
  ItemDraft,
  TagChoice,
  ItemType,
  LoginType,
  UpdatePasswordType,
  UpdateUsernameType,
  UserType,
} from '@/lib/types.ts';

import { preferencesStore } from './preferencesStore.ts';

class MainStore {
  prefStore: typeof preferencesStore;
  items: ItemType[] = [];
  tags: Record<number, Tag> = {};
  folders: Folder[] = [];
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
  user: UserType | null = null;
  isAuthRequired = null;
  isSetupRequired = null;
  isSettingsModalOpen: boolean = false;
  preSelectedItemSettingsModal: string | null = null;
  isItemModalOpen: boolean = false;
  modalOpenItemID: number | null = null;
  appInfo: {
    installed_version: string | null;
    latest_version: string | null;
    update_available: boolean | null;
  } | null = null;

  constructor(prefStore) {
    this.prefStore = prefStore;
    makeAutoObservable(this); // Makes state observable and actions transactional
    this.appInfo = { installed_version: '2.0.0', latest_version: null, update_available: null };
  }

  setIsSetupRequired = (val: boolean) => {
    this.isSetupRequired = val;
  };
  setUser = (user: UserType) => {
    this.user = user;
  };

  unsetUser = () => {
    this.user = null;
  };
  setIsAuthRequired = (val: boolean) => {
    this.isAuthRequired = val;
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
    unorganized: 0,
    byFolder: {} as Record<number, number>,
    untagged: 0,
    byTag: {} as Record<number, number>,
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
      const deep = this.prefStore.includeSubfolderItems;
      const data = await api<typeof this.counts>('counts?deep=' + Number(deep));
      if (this.prefStore.includeSubfolderItems === deep) this.counts = data;
    });
  reload = async () => {
    await Promise.all([this.fetchItems(), this.fetchCounts(), this.fetchTags(), this.fetchFolders()]);
    return true;
  };
  createTags = (titles: string[]) =>
    attempt(async () => {
      await resolveTagIds(titles.map((title) => 'create:' + title));
      await this.fetchTags();
      return true;
    });
  onDeleteTag = (id: number) =>
    attempt(async () => {
      await api('tags/' + id, {}, 'DELETE');
      return this.reload();
    });
  renameTag = (id: number, title: string) =>
    attempt(async () => {
      await api('tags/' + id, { title }, 'PATCH');
      return this.reload();
    });
  saveFolder = (data: Omit<Folder, 'id'>, id?: number) =>
    attempt(async () => {
      const saved = await api<Folder>(id ? 'folders/' + id : 'folders', data, id ? 'PATCH' : 'POST');
      const previous = this.folders.find((f) => f.id === saved.id);
      this.folders = [...this.folders.filter((f) => f.id !== saved.id), saved];
      if (previous && previous.parent !== saved.parent) await Promise.all([this.fetchCounts(), this.fetchItems()]);
      return saved;
    });
  deleteFolder = (id: number) =>
    attempt(async () => {
      await api('folders/' + id, {}, 'DELETE');
      return this.reload();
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
  getUser = async (silent = false) => {
    const me = await attempt(() => api<{ username: string | null; setup: boolean }>('auth/me'));
    if (!me) {
      this.setIsSetupRequired(false);
      this.setIsAuthRequired(true);
      return null;
    }
    this.setIsSetupRequired(me.setup);
    this.setIsAuthRequired(!me.username && !me.setup);
    if (!me.username) return null;
    this.setUser({ username: me.username, id: 1 });
    return true;
  };
  initializeDatabase = async () => {
    this.setIsSetupRequired(false);
    return true;
  };
  authenticate = (action: string, values: LoginType) =>
    attempt(async () => {
      const { username } = await api<{ username: string }>('auth/' + action, values);
      this.setUser({ username, id: 1 });
      this.setIsSetupRequired(false);
      this.setIsAuthRequired(false);
      return true;
    });
  createUser = (values: CreateUserType) => this.authenticate('setup', values);
  login = (values: LoginType) => this.authenticate('login', values);
  updateUsername = (values: UpdateUsernameType & { current: string }) =>
    this.authenticate('change', { ...values, password: values.current });
  updatePassword = (values: UpdatePasswordType & { current: string }) =>
    this.authenticate('change', { ...values, username: this.user.username });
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
