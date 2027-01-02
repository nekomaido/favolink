import { makeAutoObservable, autorun } from 'mobx';
import { api } from '../../../src/api';

const DEFAULT_APP_NAME = 'Favolink';
const DEFAULT_APP_LOGO = '/favolink.svg';
const defaultIcons = typeof document === 'undefined'
  ? []
  : Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"][href], link[rel="apple-touch-icon"][href]'), (link) => ({
      link,
      href: link.getAttribute('href')!,
      type: link.getAttribute('type'),
    }));

function applyBrandingToDocument(name: string, logoHref?: string) {
  if (typeof document === 'undefined') return;
  document.title = name;
  for (const { link, href, type } of defaultIcons) {
    link.setAttribute('href', logoHref ?? href);
    if (!logoHref && type) link.type = type;
    else link.removeAttribute('type');
  }
}

type Branding = { name: string; hasLogo: boolean; version: string };

class PreferencesStore {
  includeSubfolderItems = false;
  appName = '';
  hasCustomLogo = false;
  logoVersion = '';
  private brandingRevision = 0;

  constructor() {
    makeAutoObservable(this);

    this.load();

    autorun(() => {
      localStorage.setItem(
        'library:preferences',
        JSON.stringify({
          folderScope: this.includeSubfolderItems ? 'tree' : 'direct',
          appName: this.appName,
          hasCustomLogo: this.hasCustomLogo,
          logoVersion: this.logoVersion,
        })
      );
      applyBrandingToDocument(this.displayAppName, this.hasCustomLogo ? this.displayAppLogo : undefined);
    });
  }

  get displayAppName() {
    return this.appName.trim() || DEFAULT_APP_NAME;
  }

  get displayAppLogo() {
    return this.hasCustomLogo
      ? '/api/v1/branding/logo' + (this.logoVersion ? '?v=' + encodeURIComponent(this.logoVersion) : '')
      : DEFAULT_APP_LOGO;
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
      if (typeof data.appName === 'string') this.appName = data.appName;
      if (typeof data.hasCustomLogo === 'boolean') this.hasCustomLogo = data.hasCustomLogo;
      if (typeof data.logoVersion === 'string') this.logoVersion = data.logoVersion;
    } catch {
      // Ignore storage errors - failing silently is acceptable for preferences
    }
  }

  loadBranding = async () => {
    const revision = ++this.brandingRevision;
    try {
      const data = await api<Branding>('branding');
      if (revision === this.brandingRevision) this.setBranding(data);
    } catch {
      // Keep local fallback if offline or unavailable.
    }
  };

  private setBranding({ name, hasLogo, version }: Branding) {
    this.brandingRevision++;
    this.appName = name;
    this.hasCustomLogo = hasLogo;
    this.logoVersion = version;
  }

  saveBranding = async (changes: { name?: string; logo?: string }) => {
    this.setBranding(await api<Branding>('branding', changes, 'PATCH'));
  };

  setIncludeSubfolderItems = (val: boolean) => {
    this.includeSubfolderItems = val;
  };
}

export const preferencesStore = new PreferencesStore();
