import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, Chip, Field, Notice, PageTitle, SectionLabel, Sheet, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { useProfile } from '../lib/hooks';
import { saveRows } from '../lib/repo';
import { refreshSyncCounts, useSyncStatus } from '../lib/syncStatus';
import { db } from '../lib/db';
import { DAY_SHORT, WEEK_ORDER } from '../lib/dates';
import { EQUIPMENT, type Equipment, type Profile } from '../domain/types';
import { EQUIPMENT_LABEL } from '../components/ExercisePicker';
import { buildExport, deleteAccountOnServer, downloadText } from '../lib/account';
import { InstallCard } from '../components/InstallCard';

function timeAgo(iso: string | null): string {
  if (!iso) return 'Not yet';
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function ProfileScreen() {
  const { userId, email, signOut } = useAuth();
  const profile = useProfile(userId);
  const sync = useSyncStatus();
  const [confirmOut, setConfirmOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState('');
  const [failedRows, setFailedRows] = useState<{ key: string; table: string; message: string }[]>([]);

  useEffect(() => {
    void refreshSyncCounts();
    void db.outbox.toArray().then((all) =>
      setFailedRows(all.filter((e) => e.failed).map((e) => ({ key: e.key, table: e.table, message: e.failed!.message })))
    );
  }, [sync.failed]);

  if (!profile) return <Spinner />;
  const update = (patch: Partial<Profile>) => saveRows('profiles', [{ ...profile, ...patch }]);
  const toggleEquipment = (e: Equipment) => {
    const has = profile.equipment.includes(e);
    void update({ equipment: has ? profile.equipment.filter((x) => x !== e) : [...profile.equipment, e] });
  };
  const toggleDay = (d: number) => {
    const has = profile.training_days.includes(d);
    const next = has ? profile.training_days.filter((x) => x !== d) : [...profile.training_days, d].sort((a, b) => a - b);
    if (next.length) void update({ training_days: next });
  };

  return (
    <div className="pb-10">
      <PageTitle eyebrow="Account, units and data" title="Profile" />
      <div className="px-6">
        <Card className="flex items-center gap-4 p-4">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-raised font-display text-xl font-semibold text-lime">
            {(profile.display_name || '?').slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold">{profile.display_name || 'No name'}</p>
            <p className="truncate text-sm text-muted">{email}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => { setName(profile.display_name); setEditingName(true); }}>Edit</Button>
        </Card>
      </div>

      <SectionLabel>Units</SectionLabel>
      <div className="flex gap-2 px-6" role="group" aria-label="Weight units">
        <Chip selected={profile.units === 'kg'} onClick={() => update({ units: 'kg' })}>Kilograms (kg)</Chip>
        <Chip selected={profile.units === 'lb'} onClick={() => update({ units: 'lb' })}>Pounds (lb)</Chip>
      </div>

      <SectionLabel>Preferred training days</SectionLabel>
      <div className="grid grid-cols-7 gap-1.5 px-6">
        {WEEK_ORDER.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={profile.training_days.includes(d)}
            onClick={() => toggleDay(d)}
            className={`h-11 rounded-[12px] border text-xs font-semibold ${profile.training_days.includes(d) ? 'border-lime bg-lime text-bg' : 'border-control text-muted'}`}
          >
            {DAY_SHORT[d]}
          </button>
        ))}
      </div>
      <p className="px-6 pt-2 text-sm text-muted">To change which workout falls on which day, use the Workout tab.</p>

      <SectionLabel>Equipment</SectionLabel>
      <div className="flex flex-wrap gap-2 px-6">
        {EQUIPMENT.map((e) => (
          <Chip key={e} selected={e === 'bodyweight' || profile.equipment.includes(e)} disabled={e === 'bodyweight'} onClick={() => toggleEquipment(e)}>
            {EQUIPMENT_LABEL[e]}
          </Chip>
        ))}
      </div>
      <p className="px-6 pt-2 text-sm text-muted">Used when suggesting swaps and new workouts.</p>

      <SectionLabel>
        <span id="sync">Sync</span>
      </SectionLabel>
      <div className="px-6">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Icon name={sync.online ? 'cloud' : 'offline'} className={sync.online ? 'text-lime' : 'text-muted'} />
            <div className="flex-1">
              <p className="font-medium">{sync.online ? (sync.syncing ? 'Syncing…' : 'Online') : 'Offline'}</p>
              <p className="text-sm text-muted">
                Last synced: {timeAgo(sync.lastSyncedAt)}
                {sync.pending ? ` · ${sync.pending} waiting` : ' · Everything saved'}
              </p>
            </div>
          </div>
          {!sync.online && <p className="mt-3 text-sm text-muted">You can keep training. Changes are saved on this device and upload when you're back online.</p>}
          {sync.lastError && sync.online && <p className="mt-3 text-sm text-muted">Last attempt failed: {sync.lastError}. It will retry automatically.</p>}
          {failedRows.length > 0 && (
            <div className="mt-3">
              <Notice tone="error">
                {failedRows.length} change{failedRows.length === 1 ? ' was' : 's were'} rejected by the server and kept on this device only.
                <span className="mt-1 block text-xs opacity-80">{failedRows[0]!.table}: {failedRows[0]!.message}</span>
              </Notice>
            </div>
          )}
        </Card>
      </div>

      <SectionLabel>Account</SectionLabel>
      <div className="flex flex-col gap-3 px-6">
        <Button variant="secondary" block onClick={() => setConfirmOut(true)}>Sign out</Button>
        <Button variant="secondary" block onClick={async () => { const { filename, json } = await buildExport(); downloadText(filename, json); }}>
          Download my data
        </Button>
        <p className="text-sm text-muted">
          Your data is private to your account: the server only returns rows you own. The download is a JSON file of everything on this device.
        </p>
        <Button variant="ghost" block className="text-alert" onClick={() => { setDeleteText(''); setDeleteError(null); setDeleting(true); }}>
          Delete account
        </Button>
      </div>

      <InstallCard />

      <Sheet open={editingName} onClose={() => setEditingName(false)} title="Your name">
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            await update({ display_name: name.trim().slice(0, 60) });
            setEditingName(false);
          }}
        >
          <Field label="Name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button type="submit" block>Save</Button>
        </form>
      </Sheet>

      <Sheet open={deleting} onClose={() => !deleteBusy && setDeleting(false)} title="Delete your account?">
        <p className="text-muted">
          This permanently deletes your account and every workout, plan, check-in, journal entry and badge, on all devices. It cannot be undone. You can download your data first.
        </p>
        <form
          className="mt-5 flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (deleteText !== 'DELETE') return;
            setDeleteBusy(true);
            setDeleteError(null);
            const res = await deleteAccountOnServer();
            if (res.ok) {
              await signOut();
              return;
            }
            setDeleteError(res.message);
            setDeleteBusy(false);
          }}
        >
          <Field label="Type DELETE to confirm" value={deleteText} autoCapitalize="characters" autoComplete="off" onChange={(e) => setDeleteText(e.target.value.trim())} />
          {deleteError && <Notice tone="error">{deleteError}</Notice>}
          <Button type="submit" variant="danger" block disabled={deleteText !== 'DELETE' || deleteBusy}>
            {deleteBusy ? 'Deleting…' : 'Delete account permanently'}
          </Button>
          <Button variant="ghost" block disabled={deleteBusy} onClick={() => setDeleting(false)}>Cancel</Button>
        </form>
      </Sheet>

      <Sheet open={confirmOut} onClose={() => setConfirmOut(false)} title="Sign out?">
        {sync.pending + sync.failed > 0 ? (
          <Notice tone="error">
            {sync.pending + sync.failed} change{sync.pending + sync.failed === 1 ? ' has' : 's have'} not uploaded yet. Signing out now removes {sync.pending + sync.failed === 1 ? 'it' : 'them'} from this device for good.
            {sync.online ? ' Wait a moment for sync to finish.' : ' Connect to the internet first to keep them.'}
          </Notice>
        ) : (
          <p className="text-muted">Your data is saved to your account. Signing out removes it from this device.</p>
        )}
        <div className="mt-6 flex flex-col gap-3">
          <Button variant={sync.pending + sync.failed > 0 ? 'danger' : 'primary'} block onClick={() => void signOut()}>
            {sync.pending + sync.failed > 0 ? 'Sign out anyway' : 'Sign out'}
          </Button>
          <Button variant="ghost" block onClick={() => setConfirmOut(false)}>Cancel</Button>
        </div>
      </Sheet>
    </div>
  );
}
