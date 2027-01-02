import { useContext } from 'react';
import { observer } from 'mobx-react-lite';
import { StoreContext } from '@/store/storeContext';

export const Logo = observer(({ large = false, defaultBrand = false }: { large?: boolean; defaultBrand?: boolean } = {}) => {
  const { prefStore } = useContext(StoreContext);
  const size = large ? 32 : 24;
  const src = defaultBrand ? '/favolink.svg' : prefStore.displayAppLogo;
  const name = defaultBrand ? 'Favolink' : prefStore.displayAppName;
  return (
    <div className="flex min-w-0 items-center justify-center gap-2">
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-sm object-contain"
        style={{ width: size, height: size }}
      />
      <h2
        className={
          large
            ? 'truncate text-2xl font-semibold tracking-tight'
            : 'truncate text-xl font-semibold tracking-tight'
        }
      >
        {name}
      </h2>
    </div>
  );
});
