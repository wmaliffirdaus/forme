import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Chip, Empty, Header, IconButton, Notice, Sheet, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { useJournal, useSessions } from '../lib/hooks';
import { deleteJournalEntry, saveJournalEntry } from '../lib/wellbeing';
import { formatLongDate, localDate, parseLocalDate } from '../lib/dates';

export const JOURNAL_TAGS = ['Strong', 'Motivated', 'Proud', 'Tired', 'Sore', 'Stressed', 'Low energy', 'Distracted'];

export function JournalList() {
  const entries = useJournal();
  if (!entries) return <Spinner />;
  return (
    <div className="pb-10">
      <Header
        back="/progress"
        title="Journal"
        right={
          <Link to="/journal/new" aria-label="New entry" className="mr-2 grid h-11 w-11 place-items-center rounded-full bg-lime text-bg">
            <Icon name="plus" />
          </Link>
        }
      />
      {entries.length === 0 ? (
        <Empty
          icon="book"
          title="Your training journal"
          body="Write a line after a session: how it felt, what worked, what to change. It helps you notice patterns."
          action={<Link to="/journal/new" className="inline-flex h-12 items-center rounded-full bg-lime px-6 font-semibold text-bg">Write first entry</Link>}
        />
      ) : (
        <ul className="flex flex-col gap-3 px-6">
          {entries.map((e) => (
            <li key={e.id}>
              <Link to={`/journal/${e.id}`} className="block rounded-[20px] border border-hair bg-surface p-4 hover:bg-raised">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted">{formatLongDate(parseLocalDate(e.entry_date))}</p>
                  {e.energy != null && <span className="tnum text-xs text-muted">Energy {e.energy}/5</span>}
                </div>
                <p className="mt-2 line-clamp-3 whitespace-pre-wrap">{e.body}</p>
                {e.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {e.tags.map((t) => (
                      <span key={t} className="rounded-full border border-control px-2.5 py-0.5 text-xs text-muted">{t}</span>
                    ))}
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function JournalEditor() {
  const { entryId } = useParams();
  const isNew = entryId === 'new';
  const { userId } = useAuth();
  const entries = useJournal();
  const sessions = useSessions();
  const navigate = useNavigate();
  const existing = entries?.find((e) => e.id === entryId);
  const [date, setDate] = useState(localDate());
  const [body, setBody] = useState('');
  const [energy, setEnergy] = useState<number | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (existing && !loaded) {
      setLoaded(true);
      setDate(existing.entry_date);
      setBody(existing.body);
      setEnergy(existing.energy);
      setTags(existing.tags);
      setSessionId(existing.session_id);
    }
  }, [existing, loaded]);

  const sameDay = useMemo(
    () => (sessions ?? []).filter((s) => s.status === 'completed' && localDate(new Date(s.started_at)) === date),
    [sessions, date]
  );
  // A new entry for a day with one workout links to it by default.
  useEffect(() => {
    if (isNew && sessionId === null && sameDay.length === 1) setSessionId(sameDay[0]!.id);
  }, [isNew, sameDay, sessionId]);

  if (!entries || !sessions) return <Spinner />;
  if (!isNew && !existing) return <Navigate to="/journal" replace />;

  async function save() {
    if (!body.trim()) return setError('Write something first.');
    if (!date || date > localDate()) return setError('Choose today or an earlier date.');
    await saveJournalEntry(userId!, {
      id: existing?.id, entry_date: date, body, energy, tags,
      session_id: sameDay.some((s) => s.id === sessionId) ? sessionId : null
    });
    navigate('/journal', { replace: true });
  }

  return (
    <div className="pb-10">
      <Header back="/journal" title={isNew ? 'New entry' : 'Edit entry'} right={!isNew ? <IconButton icon="trash" label="Delete entry" className="text-muted" onClick={() => setConfirm(true)} /> : undefined} />
      <div className="flex flex-col gap-5 px-6">
        <div>
          <label htmlFor="entry-date" className="mb-2 block text-sm font-medium text-muted">Date</label>
          <input id="entry-date" type="date" value={date} max={localDate()} onChange={(e) => { setDate(e.target.value); setSessionId(null); }}
            className="h-13 w-full rounded-[14px] border border-control bg-surface px-4 text-[16px] [color-scheme:dark] focus:border-lime focus:outline-none" />
        </div>
        <div>
          <label htmlFor="entry-body" className="mb-2 block text-sm font-medium text-muted">How did it go?</label>
          <textarea id="entry-body" rows={7} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What felt good, what was hard, what to try next time…"
            className="w-full rounded-[14px] border border-control bg-surface p-4 text-[16px] placeholder:text-muted/70 focus:border-lime focus:outline-none" />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-muted">Energy</legend>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-pressed={energy === n} aria-label={`Energy ${n} of 5`} onClick={() => setEnergy(energy === n ? null : n)}
                className={`tnum h-12 rounded-[14px] border font-display text-lg font-semibold ${energy === n ? 'border-lime bg-lime text-bg' : 'border-control hover:bg-raised'}`}>
                {n}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-muted">Tags</legend>
          <div className="flex flex-wrap gap-2">
            {JOURNAL_TAGS.map((t) => (
              <Chip key={t} selected={tags.includes(t)} onClick={() => setTags((xs) => (xs.includes(t) ? xs.filter((x) => x !== t) : [...xs, t]))}>{t}</Chip>
            ))}
          </div>
        </fieldset>
        {sameDay.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-muted">Workout that day</legend>
            <div className="flex flex-wrap gap-2">
              <Chip selected={sessionId === null} onClick={() => setSessionId(null)}>None</Chip>
              {sameDay.map((s) => (
                <Chip key={s.id} selected={sessionId === s.id} onClick={() => setSessionId(s.id)}>
                  {s.name}
                  {sameDay.length > 1 && <span className="tnum opacity-70">· {new Date(s.started_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>}
                </Chip>
              ))}
            </div>
          </fieldset>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <Button size="lg" block onClick={save}>Save entry</Button>
      </div>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete this entry?">
        <p className="text-muted">It will be removed on all your devices.</p>
        <div className="mt-6 flex flex-col gap-3">
          <Button variant="danger" block onClick={async () => { await deleteJournalEntry(existing!.id); navigate('/journal', { replace: true }); }}>Delete</Button>
          <Button variant="ghost" block onClick={() => setConfirm(false)}>Cancel</Button>
        </div>
      </Sheet>
    </div>
  );
}
