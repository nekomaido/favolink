import * as React from 'react';

export const mobileQuery = '(width < 48rem), (pointer: coarse) and (height < 31rem) and (width < 60rem)';

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(() => window.matchMedia(mobileQuery).matches);

  React.useEffect(() => {
    const mql = window.matchMedia(mobileQuery);
    const onChange = () => setIsMobile(mql.matches);
    mql.addEventListener('change', onChange);
    onChange();
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}
