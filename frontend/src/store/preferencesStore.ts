import { makeAutoObservable, autorun } from 'mobx';

class PreferencesStore {
  includeSubfolderItems = false;
  displayFolderItemCounts = false;

  constructor() {
    makeAutoObservable(this);

    this.load();

    autorun(() => {
      localStorage.setItem(
        'library:preferences',
        JSON.stringify({
          folderScope: this.includeSubfolderItems ? 'tree' : 'direct',
          displayFolderItemCounts: this.displayFolderItemCounts,
        })
      );
    });
  }

  load() {
    try {
      const stored = localStorage.getItem('library:preferences');
      if (!stored) {
        return;
      }

      const data = JSON.parse(stored);

      // The old preference was saved as true even without user interaction.
      this.includeSubfolderItems = data.folderScope === 'tree';
      this.displayFolderItemCounts = data.displayFolderItemCounts === true;
    } catch {
      // Ignore storage errors - failing silently is acceptable for preferences
    }
  }

  setIncludeSubfolderItems = (val: boolean) => {
    this.includeSubfolderItems = val;
  };

  setDisplayFolderItemCounts = (val: boolean) => {
    this.displayFolderItemCounts = val;
  };
}

export const preferencesStore = new PreferencesStore();
