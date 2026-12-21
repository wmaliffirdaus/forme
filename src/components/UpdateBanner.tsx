import { useState } from 'react';
import { usePwa } from '../lib/pwa';

/** Shown when a new version is downloaded and waiting. */
export function UpdateBanner() {
  const { applyUpdate } = usePwa();
  const [hidden, setHidden] = useState(false);
  if (!applyUpdate || hidden) return null;
  return (
    <div role="status" className="pt-safe fixed inset-x-0 top-0 z-50 mx-auto max-w-[520px] px-4">
      <div className="mt-3 flex items-center gap-3 rounded-[14px] border border-line bg-raised px-4 py-2.5 text-sm shadow-lg">
        <span className="flex-1">A new version of FORME is ready.</span>
        <button type="button" className="h-9 rounded-full px-3 text-muted hover:text-ink" onClick={() => setHidden(true)}>Later</button>
        <button type="button" className="h-9 rounded-full bg-lime px-4 font-semibold text-bg" onClick={() => void applyUpdate()}>Update</button>
      </div>
    </div>
  );
}
