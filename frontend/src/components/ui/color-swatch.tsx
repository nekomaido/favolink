import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// Dice UI Radix Color Swatch, limited to the solid folder palette.
// https://diceui.com/docs/components/radix/color-swatch
export function ColorSwatch({ color, className, style, ...props }: ComponentProps<'span'> & { color: string }) {
  return (
    <span
      role="img"
      aria-label={color}
      data-slot="color-swatch"
      {...props}
      className={cn('inline-flex size-4 items-center justify-center rounded-full', className)}
      style={{ backgroundColor: color, forcedColorAdjust: 'none', ...style }}
    />
  );
}
