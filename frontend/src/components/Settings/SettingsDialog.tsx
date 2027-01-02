import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useContext, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  HardDrive,
  Import,
  Info,
  Palette,
  Puzzle,
  Shield,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { StoreContext } from '@/store/storeContext';
import { SettingsAbout } from './SettingsAbout';
import { SettingsAppearance } from './SettingsAppearance';
import { SettingsAuth } from './SettingsAuth';
import { SettingsExport } from './SettingsExport';
import { SettingsImport } from './SettingsImport';
import { SettingsIntegrations } from './SettingsIntegrations';
import { SettingsStorage } from './SettingsStorage';

const sections = [
  { id: 'auth', title: 'Authentication', icon: Shield, panel: SettingsAuth },
  { id: 'appearance', title: 'Appearance', icon: Palette, panel: SettingsAppearance },
  { id: 'integrations', title: 'Integrations', icon: Puzzle, panel: SettingsIntegrations },
  { id: 'import', title: 'Import', icon: Import, panel: SettingsImport },
  { id: 'export', title: 'Export', icon: Upload, panel: SettingsExport },
  { id: 'storage', title: 'Storage', icon: HardDrive, panel: SettingsStorage },
  { id: 'about', title: 'About', icon: Info, panel: SettingsAbout },
];

export const SettingsDialog = observer(() => {
  const store = useContext(StoreContext);
  const [selected, setSelected] = useState(store.preSelectedItemSettingsModal ?? sections[0].id);
  const [showMenu, setShowMenu] = useState(!store.preSelectedItemSettingsModal);

  const focusProps = useDialogFocus();
  return (
    <Dialog open onOpenChange={store.setIsSettingsModalOpen}>
      <DialogContent
        {...focusProps}
        aria-describedby={undefined}
        className="h-dvh max-w-full overflow-hidden rounded-none border-0 p-0 md:h-[min(660px,92dvh)] md:max-w-[min(920px,94vw)] md:rounded-xl md:border"
      >
        <DialogTitle className="sr-only">Settings</DialogTitle>
        <Tabs
          orientation="vertical"
          value={selected}
          onValueChange={setSelected}
          className="min-h-0 min-w-0 flex-row gap-0"
        >
          <div
            className={cn(
              'md:bg-sidebar w-full shrink-0 overflow-y-auto md:block md:w-52 md:border-r',
              !showMenu && 'hidden'
            )}
          >
            <div className="flex h-14 items-center gap-2.5 border-b px-5 font-semibold tracking-tight">
              <SlidersHorizontal className="size-4" />
              Settings
            </div>
            <TabsList
              aria-label="Settings"
              className="h-auto w-full flex-col items-stretch gap-1 rounded-none bg-transparent p-2.5"
            >
              {sections.map(({ id, title, icon: Icon }) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  onClick={() => setShowMenu(false)}
                  className="text-foreground dark:text-foreground hover:bg-accent/70 h-11 flex-none justify-start gap-3 border-0 px-3 data-[state=active]:bg-sidebar-accent dark:data-[state=active]:bg-sidebar-accent data-[state=active]:shadow-none md:h-9"
                >
                  <Icon className="text-muted-foreground" />
                  {title}
                  <ChevronRight className="text-muted-foreground ml-auto md:hidden" />
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <div className={cn('min-w-0 flex-1 flex-col md:flex', showMenu ? 'hidden' : 'flex')}>
            <div className="flex h-14 shrink-0 items-center gap-2 border-b pr-14 pl-3 md:pl-6">
              <Button
                variant="ghost"
                size="icon-sm"
                className="md:hidden"
                aria-label="Back to settings"
                onClick={() => setShowMenu(true)}
              >
                <ChevronLeft />
              </Button>
              <h2 className="text-lg font-semibold tracking-tight">
                {sections.find(({ id }) => id === selected)?.title}
              </h2>
            </div>
            {sections.map(({ id, panel: Panel }) => (
              <TabsContent
                key={id}
                value={id}
                className="settings-panel min-h-0 overflow-y-auto overscroll-contain p-4 md:p-6"
              >
                <Panel />
              </TabsContent>
            ))}
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
});
