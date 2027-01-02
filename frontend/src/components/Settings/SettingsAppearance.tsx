import * as React from 'react';
import { useContext, useEffect, useRef, useState } from 'react';
import { Check, Moon, RotateCcw, Sun, SunMoon, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Cropper, CropperArea, CropperImage, type CropperAreaData } from '@/components/ui/cropper';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { type Theme, useTheme } from '@/components/ThemeProvider';
import { StoreContext } from '@/store/storeContext';

const themes: { value: Theme; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: SunMoon },
];

async function exportCroppedLogo(file: File, area: CropperAreaData): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process image');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, area.x, area.y, area.width, area.height, 0, 0, size, size);
    const dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > 200_000) throw new Error('Processed logo image is too large.');
    return dataUrl;
  } finally {
    bitmap.close();
  }
}

const directImageTypes = new Set(['image/svg+xml', 'image/x-icon', 'image/vnd.microsoft.icon']);

function LogoCropEditor({
  url,
  processing,
  onClose,
  onApply,
}: {
  url: string;
  processing: boolean;
  onClose: () => void;
  onApply: (pixels: CropperAreaData) => void;
}) {
  const [cropZoom, setCropZoom] = useState(1);
  const [croppedPixels, setCroppedPixels] = useState<CropperAreaData | null>(null);

  const changeCropZoom = (zoom: number) => {
    if (zoom === cropZoom) return;
    setCroppedPixels(null);
    setCropZoom(zoom);
  };

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <Cropper
        aspectRatio={1}
        zoom={cropZoom}
        minZoom={1}
        maxZoom={3}
        withGrid
        onZoomChange={changeCropZoom}
        onCropAreaChange={(_, pixels) => setCroppedPixels(pixels.width > 0 && pixels.height > 0 ? pixels : null)}
        className="bg-muted/60 h-56 w-full rounded-md"
      >
        <CropperImage
          src={url}
          alt="Crop logo"
          onError={() => {
            onClose();
            toast.error('Could not open image');
          }}
        />
        <CropperArea />
      </Cropper>
      <div className="flex items-center gap-2">
        <ZoomOut className="text-muted-foreground size-4 shrink-0" />
        <input
          type="range"
          aria-label="Zoom"
          min={1}
          max={3}
          step={0.05}
          value={cropZoom}
          onChange={(e) => changeCropZoom(Number(e.target.value))}
          disabled={processing}
          className="accent-primary h-1.5 flex-1 cursor-pointer"
        />
        <ZoomIn className="text-muted-foreground size-4 shrink-0" />
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={processing} onClick={onClose}>
          <X className="size-4" />
          Cancel
        </Button>
        <Button type="button" size="sm" disabled={processing || !croppedPixels} onClick={() => croppedPixels && onApply(croppedPixels)}>
          {processing ? <Spinner /> : <Check className="size-4" />}
          Apply crop
        </Button>
      </div>
    </div>
  );
}

export const SettingsAppearance = observer(() => {
  const store = useContext(StoreContext);
  const pref = store.prefStore;
  const { theme, setTheme } = useTheme();
  const [nameDraft, setNameDraft] = useState<string>();
  const [pendingLogo, setPendingLogo] = useState<string | undefined>(undefined);
  const [cropSource, setCropSource] = useState<{ file: File; url: string } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cropUrl = cropSource?.url;

  useEffect(() => {
    if (cropUrl) return () => URL.revokeObjectURL(cropUrl);
  }, [cropUrl]);

  const closeCropper = () => setCropSource(null);

  const name = nameDraft ?? pref.appName;
  const editedName = nameDraft?.trim();
  const nameChanged = editedName !== undefined && editedName !== pref.appName;
  const logo = pendingLogo ?? pref.displayAppLogo;
  const dirty = nameChanged || pendingLogo !== undefined;
  const hasCustom = Boolean(pref.appName || pref.hasCustomLogo || name.trim() || pendingLogo);
  const busy = saving || processing;
  const canSave = dirty && !busy && !cropSource;
  const canReset = hasCustom && !busy;

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (directImageTypes.has(file.type)) {
      closeCropper();
      setProcessing(true);
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Could not read file'));
          reader.readAsDataURL(file);
        });
        if (dataUrl.length > 200_000) throw new Error('Logo file is too large (max 150 KB).');
        setPendingLogo(dataUrl);
        toast.success('Logo ready to save');
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not load icon file');
      } finally {
        setProcessing(false);
      }
      return;
    }

    setCropSource({ file, url: URL.createObjectURL(file) });
  };

  const handleApplyCrop = async (croppedPixels: CropperAreaData) => {
    if (!cropSource || processing) return;
    setProcessing(true);
    try {
      const dataUrl = await exportCroppedLogo(cropSource.file, croppedPixels);
      setPendingLogo(dataUrl);
      closeCropper();
      toast.success('Logo ready to save');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not crop image');
    } finally {
      setProcessing(false);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      await pref.saveBranding({ name: nameChanged ? editedName : undefined, logo: pendingLogo });
      setNameDraft(undefined);
      setPendingLogo(undefined);
      store.notifySync();
      toast.success('Appearance updated');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save appearance');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      await pref.saveBranding({ name: '', logo: '' });
      setNameDraft(undefined);
      setPendingLogo(undefined);
      closeCropper();
      store.notifySync();
      toast.success('Restored original Favolink icon and name');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not reset branding');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex max-w-lg flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="appearance-theme">Theme</Label>
        <Select value={theme} onValueChange={setTheme}>
          <SelectTrigger id="appearance-theme" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {themes.map(({ value, label, icon: Icon }) => (
              <SelectItem key={value} value={value}>
                <Icon aria-hidden="true" />
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Separator />

      <form onSubmit={handleSave} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="branding-logo">App icon</Label>
          <div className="flex items-center gap-3">
            <div className="border-input bg-field flex size-12 shrink-0 items-center justify-center rounded-md border">
              <img src={logo} alt="" width={32} height={32} className="size-8 shrink-0 rounded-sm object-contain" />
            </div>
            <Button
              id="branding-logo"
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {processing ? <Spinner /> : <Upload className="size-4" />}
              Upload logo
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/x-icon,.ico"
            hidden
            onChange={handleUpload}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="branding-name">App name</Label>
          <Input
            id="branding-name"
            value={name}
            maxLength={40}
            placeholder="Favolink"
            onChange={(e) => setNameDraft(e.target.value)}
            disabled={saving}
          />
        </div>

        {cropUrl && (
          <LogoCropEditor key={cropUrl} url={cropUrl} processing={processing} onClose={closeCropper} onApply={handleApplyCrop} />
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="submit" disabled={!canSave}>
            {saving && <Spinner />}
            Save appearance
          </Button>
          <Button type="button" variant="outline" disabled={!canReset} onClick={handleReset}>
            <RotateCcw className="size-4" />
            Reset to default
          </Button>
        </div>
      </form>
    </div>
  );
});
