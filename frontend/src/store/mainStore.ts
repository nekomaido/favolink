import { makeAutoObservable } from 'mobx';
import { toast } from 'sonner';
import { api, client } from '../../../src/api';
import { importData, exportData } from '../../../src/transfer';
import { type Tag, type Item } from '../../../shared';
const display = (b: Item): ItemType => ({
  ...b,
  comments: b.notes,
  created_at: new Date(b.created).toLocaleString(),
  updated_at: new Date(b.updated).toLocaleString(),
});
const payload = (b: ItemType) => ({ ...b, notes: b.comments || '', tags: (b.tags || []).map(Number) });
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
  ItemType,
  LoginType,
  TagFilterType,
  TagsObjectType,
  TagType,
  UpdatePasswordType,
  UpdateUsernameType,
  UserType,
} from '@/lib/types.ts';

import { preferencesStore } from './preferencesStore.ts';

class MainStore {
  prefStore: typeof preferencesStore;
  items: ItemType[] = [];
  tags: TagsObjectType = [];
  user: UserType | null = null;
  isAuthRequired = null;
  isSetupRequired = null;
  isSettingsModalOpen: boolean = false;
  preSelectedItemSettingsModal: string | null = null;
  tagFilter: TagFilterType = null; // Default to null for no tag selected. 'none' for without any tags
  isItemModalOpen: boolean = false;
  modalOpenItemID: number | null = null;
  appInfo: {
    installed_version: string | null;
    latest_version: string | null;
    update_available: boolean | null;
  } | null = null;
  keepBulkActionsToolbar = false;

  constructor(prefStore) {
    this.prefStore = prefStore;
    makeAutoObservable(this); // Makes state observable and actions transactional
    this.appInfo = { installed_version: '2.0.0', latest_version: null, update_available: null };
  }

  setIsSetupRequired = (val: boolean) => {
    this.isSetupRequired = val;
  };
  setTagFilter = (val: TagFilterType) => {
    this.tagFilter = val;
  };

  get itemListFilters() {
    const tagFilter = this.tagFilter;
    const responseOutput = (val: any) => ({
      tags: val,
    });

    if (tagFilter === null || tagFilter === 'none') {
      return responseOutput(tagFilter);
    }

    if (!this.prefStore.includeNestedTagItems) {
      return responseOutput([tagFilter]);
    }

    const selectedTag = this.tags[tagFilter] ?? null;
    // Tag doesn't exist. This can happen when user manually changes URL to a non existing tag ID or when the selected tag has been deleted since the last load.
    if (!selectedTag) {
      return responseOutput([tagFilter]);
    }

    const childTagIDs = this.tagsArray
      .filter((tag) => tag.fullPathIDs.startsWith(`${selectedTag.fullPathIDs}/`) && tag.id !== selectedTag.id)
      .map((tag) => tag.id);

    return responseOutput([selectedTag.id, ...childTagIDs]);
  }

  setUser = (user: UserType) => {
    this.user = user;
  };

  unsetUser = () => {
    this.user = null;
  };
  setTags = (tags: TagsObjectType) => {
    const renderTagSegment = (tag: TagType) => {
      let fullPath = '';
      let fullPathIDs = '';
      if (tag.parent !== 0) {
        const parentTag = tags[tag.parent];
        if (parentTag) {
          const paths = renderTagSegment(parentTag);
          fullPath += paths.fullPath + '/';
          fullPathIDs += paths.fullPathIDs + '/';
        }
      }
      fullPath += tag.title.replaceAll('/', '\\/');
      fullPathIDs += String(tag.id);
      return { fullPath, fullPathIDs };
    };

    for (const tagID in tags) {
      const tag = tags[tagID];
      const { fullPath, fullPathIDs } = renderTagSegment(tag);
      tag.fullPath = fullPath;
      tag.fullPathIDs = fullPathIDs;
      tag.pinned = !!tag.pinned;
    }

    this.tags = tags as TagsObjectType;
  };
  get tagsArray() {
    const tagsArray = Object.values(this.tags) as TagType[];

    tagsArray.sort((a, b) => {
      return a.fullPath.localeCompare(b.fullPath);
    });

    return tagsArray;
  }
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
  counts = { all: 0, untagged: 0, byTag: {} as Record<number, number> };
  query = '';
  loaded = false;
  generation = 0;
  fetchTags = () =>
    attempt(async () => {
      const rows = await api<Tag[]>('tags');
      this.setTags(Object.fromEntries(rows.map((t) => [t.id, { ...t, parent: t.parent ?? 0 }])) as TagsObjectType);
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
      const deep = this.prefStore.includeNestedTagItems;
      const data = await api<typeof this.counts>('counts?deep=' + Number(deep));
      if (this.prefStore.includeNestedTagItems === deep) this.counts = data;
    });
  reload = async () => {
    await Promise.all([this.fetchItems(), this.fetchCounts(), this.fetchTags()]);
    return true;
  };
  createTag = (title: string) =>
    attempt(async () => {
      const t = await api<Tag>('tags', { title });
      await this.fetchTags();
      return t.id;
    });
  onDeleteTag = (id: number) =>
    attempt(async () => {
      await api('tags/' + id, {}, 'DELETE');
      return this.reload();
    });
  patchTag = (id: number, patch: Partial<Tag>) =>
    attempt(async () => {
      const t = { ...this.tags[id], ...patch };
      await api('tags/' + id, { ...t, parent: t.parent || null }, 'PATCH');
      return this.reload();
    });
  updateTag = (id: number, parent: number, title: string, description: string) =>
    this.patchTag(id, { parent, title, description });
  onChangeTagColor = (id: number, color: string) => this.patchTag(id, { color });
  updateTagPinned = (id: number, pinned: boolean) => this.patchTag(id, { pinned });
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
    newSelectedTagsAll: string[];
    newSelectedTagsSome: string[];
  }) =>
    attempt(async () => {
      for (const b of this.items.filter((b) => itemIds.includes(b.id))) {
        const tags = [
          ...newSelectedTagsAll.map(Number),
          ...b.tags.filter((t) => newSelectedTagsSome.map(Number).includes(t)),
        ];
        await api('bookmarks/' + b.id, { ...payload(b), tags }, 'PATCH');
      }
      return this.reload();
    });
  createItem = (data: ItemType, skip = false) =>
    attempt(async () => {
      await api('bookmarks', payload(data));
      if (!skip) toast.success('Bookmark saved');
      return this.reload();
    });
  updateItem = (data: ItemType, id: number, refreshImage: boolean) =>
    attempt(async () => {
      await api('bookmarks/' + id, payload(data), 'PATCH');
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
  exportBookmarks = (format: string) => attempt(async () => exportData(await api<Tag[]>('tags'), format));
  fetchUrlMetadata = (url: string) =>
    attempt(async () => ({ data: await api<Pick<Item, 'title' | 'description' | 'image'>>('metadata', { url }) }));
  setKeepBulkActionsToolbar = (val: boolean) => {
    this.keepBulkActionsToolbar = val;
  };
}

export const mainStore = new MainStore(preferencesStore);
