import { useState } from 'react';
import { Button, Card, SectionLabel } from './ui';
import { Icon } from './Icon';
import { isIosSafari, isStandalone, pwa, usePwa } from '../lib/pwa';

/** Offers to install FORME as an app. Hidden once installed. */
export function InstallCard() {
  const { installPrompt, installed } = usePwa();
  const [busy, setBusy] = useState(false);
  if (installed || isStandalone()) return null;
  const ios = isIosSafari();
  if (!installPrompt && !ios) return null;

  return (
    <>
      <SectionLabel>App</SectionLabel>
      <div className="px-6">
        <Card className="flex gap-4 p-4" aria-label="Install FORME">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised text-lime"><Icon name="plus" size={20} /></span>
          <div className="flex-1">
            <p className="font-semibold">Install FORME</p>
            {installPrompt ? (
              <>
                <p className="mt-1 text-sm text-muted">Open it from your home screen, full screen, and use it offline in the gym.</p>
                <Button
                  size="sm"
                  className="mt-3"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await installPrompt.prompt();
                    const { outcome } = await installPrompt.userChoice;
                    if (outcome === 'accepted') pwa.setInstalled();
                    else pwa.setInstallPrompt(null); // the browser allows one prompt per event
                    setBusy(false);
                  }}
                >
                  Install
                </Button>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted">
                In Safari, tap <span className="font-semibold text-ink">Share</span>, then <span className="font-semibold text-ink">Add to Home Screen</span>.
              </p>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
