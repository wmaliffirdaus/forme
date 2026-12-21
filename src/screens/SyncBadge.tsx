import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { useSyncStatus } from '../lib/syncStatus';

/** A quiet indicator: shows only when something is worth knowing. */
export function SyncBadge() {
  const s = useSyncStatus();
  if (s.online && !s.pending && !s.failed && !s.lastError) return null;
  const label = !s.online
    ? 'Offline · saved on this device'
    : s.failed
      ? `${s.failed} not synced`
      : s.syncing
        ? 'Syncing…'
        : s.pending
          ? `${s.pending} waiting to sync`
          : 'Sync paused';
  return (
    <Link
      to="/profile#sync"
      className={`mt-1 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium ${s.failed ? 'border-alert/50 text-alert' : 'border-control text-muted'}`}
    >
      <Icon name={s.online ? 'cloud' : 'offline'} size={15} />
      {label}
    </Link>
  );
}
