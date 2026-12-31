import { ARCHIVED } from '../../../shared';
import { useUrlState } from './useUrlState';

export function useItemListState() {
  const { searchParams, setUrlState } = useUrlState();
  const value = Number(searchParams.get('folder'));
  const folderId = value >= ARCHIVED && Number.isSafeInteger(value) ? value : 0;
  const selected = searchParams.get('tags') || '';
  const untagged = selected === 'none';
  const tags = [
    ...new Set(
      selected
        .split(',')
        .map(Number)
        .filter((n) => Number.isSafeInteger(n) && n > 0)
    ),
  ].slice(0, 50);
  // Tag filters span the whole library, even on links containing both parameters.
  const folder = untagged || tags.length > 0 ? 0 : folderId;
  const setTags = (ids: number[] | 'none') =>
    setUrlState({ folder: null, tags: ids === 'none' ? 'none' : ids.join(','), page: 1 });
  const toggleTag = (id: number) => setTags(tags.includes(id) ? tags.filter((t) => t !== id) : [...tags, id]);
  const selectFolder = (id: number) => setUrlState({ folder: id || null, tags: null, page: 1 });
  return { folder, tags, untagged, setTags, toggleTag, selectFolder, tagQuery: untagged ? 'none' : tags.join(',') };
}
