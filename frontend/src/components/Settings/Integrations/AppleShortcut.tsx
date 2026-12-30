import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.tsx';
import { Button } from '@/components/ui/button.tsx';
import { toast } from 'sonner';
import { InstallStep } from './InstallStep.tsx';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.tsx';
import { IconDeviceDesktop, IconDeviceMobile, IconDeviceTablet } from '@tabler/icons-react';
import { ChevronRightIcon, Layers2, Copy } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile.ts';

export const AppleShortcut = ({ onSuccess }: { onSuccess?: () => void }) => {
  const isMobile = useIsMobile();
  const defaultOpenTab = isMobile ? 'ios' : 'macos';

  const prefix = window.location.origin + '/create-item?url=';
  const copyPrefix = async () => {
    try {
      await navigator.clipboard.writeText(prefix);
      toast.success('Favolink URL prefix copied');
      onSuccess?.();
    } catch {
      toast.error('Select the URL prefix to copy it manually.');
    }
  };
  return (
    <Card className="gap-5">
      <CardHeader className="flex flex-row items-start gap-4 space-y-0">
        <div className="bg-muted mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
          <Layers2 className="text-muted-foreground h-6 w-6" />
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <CardTitle className="text-lg">Apple Shortcut (Mac / iPhone / iPad)</CardTitle>
          <CardDescription>
            Save links directly from the iPhone, iPad and Mac share sheet and Mac services menu.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col items-start gap-3">
          <code className="bg-muted max-w-full rounded px-2 py-1 text-sm break-all select-all">{prefix}</code>
          <Button variant="outline" onClick={copyPrefix}>
            <Copy />
            Copy shortcut URL prefix
          </Button>
        </div>
        <div className="flex flex-col gap-1.5">
          <Collapsible className="data-[state=open]:border-border data-[state=open]:bg-muted/40 rounded-md border border-transparent">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="group w-full justify-start">
                <ChevronRightIcon className="mr-2 h-4 w-4 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-90" />
                How to set up Add to Favolink
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 p-4">
              {[
                'In Apple Shortcuts, create a shortcut named Add to Favolink. In Details, enable Show in Share Sheet and accept URLs. On Mac you can also enable Use as Quick Action in the Services menu.',
                'Add the URL Encode action and choose Shortcut Input.',
                'Add a Text action. Paste the prefix above, then insert the encoded URL variable immediately after the equals sign.',
                'Add Open URLs with the Text result and save your shortcut. Try sharing a link, then review the bookmark in Favolink and select Save.',
              ].map((text, index) => (
                <InstallStep key={index} text={text} index={index} />
              ))}
              <p className="text-muted-foreground text-sm">
                Use a Favolink address that your Apple device can reach. A local address such as 127.0.0.1 only works on
                the computer running Favolink.
              </p>
            </CollapsibleContent>
          </Collapsible>

          <Collapsible className="data-[state=open]:border-border data-[state=open]:bg-muted/40 rounded-md border border-transparent">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="group w-full justify-start">
                <ChevronRightIcon className="mr-2 h-4 w-4 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-90" />
                How to use?
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 p-4">
              <Tabs defaultValue={defaultOpenTab} className="w-full">
                <TabsList className="flex w-full">
                  <TabsTrigger value="macos" className="flex-2/5 gap-2 md:flex-1">
                    <IconDeviceDesktop className="h-4 w-4" />
                    <span className="font-medium">Mac</span>
                  </TabsTrigger>
                  <TabsTrigger value="ios" className="flex-3/5 gap-2 md:flex-1">
                    <IconDeviceMobile className="h-4 w-4 shrink-0" /> iPhone /
                    <IconDeviceTablet className="h-4 w-4 shrink-0" /> iPad
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="macos" className="space-y-6 pt-4">
                  <div className="space-y-2">
                    <h4 className="mb-4 text-sm font-semibold">Using the Services menu</h4>
                    {[
                      'Highlight any visible URL in an app, or right-click a selected link in your browser.',
                      <>
                        Open the <span className="font-semibold">Services</span> menu.
                      </>,
                      <>
                        Select <span className="text-foreground font-medium">Add to Favolink</span> to send the selected
                        link to Favolink.
                      </>,
                      <>
                        Optionally, add notes and tags, then click <span className="font-semibold">Save</span>.
                      </>,
                      'The selected link will be stored and available in Favolink.',
                    ].map((text, index) => (
                      <InstallStep key={index} text={text} index={index} />
                    ))}
                  </div>

                  <div className="space-y-2 pt-4">
                    <h4 className="mb-4 text-sm font-semibold">Using the Share menu</h4>
                    {[
                      <>Open the webpage you want to save in Safari or another browser on your Mac.</>,
                      <>
                        Open the app's <span className="font-semibold">File</span> →{' '}
                        <span className="font-semibold">Share</span> menu, or use the browser's Share button if it is
                        available.
                      </>,
                      <>
                        Select <span className="font-semibold">Shortcuts</span> first, then choose{' '}
                        <span className="text-foreground font-medium">Add to Favolink</span>.
                      </>,
                      <>Optionally, add notes and tags, then click Save.</>,
                      <>The webpage will be stored and available in Favolink.</>,
                    ].map((text, index) => (
                      <InstallStep key={index} text={text} index={index} />
                    ))}
                    <p className="text-muted-foreground mt-4 space-y-2 border-t pt-4 text-xs leading-relaxed">
                      If the shortcut doesn't appear in the Share menu, check System Settings → Privacy & Security →
                      Extensions → Sharing and ensure Shortcuts is enabled.
                    </p>
                  </div>
                </TabsContent>
                <TabsContent value="ios" className="space-y-2 pt-4">
                  {[
                    'Open the webpage you want to save in Safari or another browser on your iPhone or iPad.',
                    <>
                      Tap the browser's <span className="font-semibold">Share</span> button.
                    </>,
                    <>
                      Select <span className="font-semibold">Add to Favolink</span> to send the current page or link to
                      Favolink.
                    </>,
                    <>
                      Optionally, add notes and tags, then click <span className="font-semibold">Save</span>.
                    </>,
                    'The webpage will be stored and available in Favolink.',
                  ].map((text, index) => (
                    <InstallStep key={index} text={text} index={index} />
                  ))}
                </TabsContent>
              </Tabs>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </CardContent>
    </Card>
  );
};
