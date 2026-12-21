import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from './ui';
import { Icon } from './Icon';
import { applyCoachAction, dismissRecommendation } from '../lib/smart';
import type { Recommendation } from '../domain/coach';

const ACTION_LABEL = { set_weight: 'Update my plan', set_reps: 'Update my plan', swap: 'Swap in my plan' } as const;

export function RecommendationCard({ rec, compact }: { rec: Recommendation; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const a = rec.action;
  return (
    <article className="rounded-[20px] border border-hair bg-surface p-4" aria-label={rec.title}>
      <div className="flex gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised text-lime">
          <Icon name="spark" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{rec.title}</h3>
          <p className="mt-1 text-sm text-muted">{rec.body}</p>
          {!compact && (
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 h-8 text-sm font-medium text-ink underline-offset-4 hover:underline">
              {open ? 'Hide explanation' : 'Why?'}
            </button>
          )}
          {open && <p className="mt-1 text-sm text-muted">{rec.why}</p>}
        </div>
      </div>
      {!compact && (
        <div className="mt-4 flex flex-wrap gap-2 pl-[52px]">
          {a && a.type === 'link' && (
            <Link to={a.to} className="inline-flex h-9 items-center rounded-full bg-lime px-4 text-sm font-semibold text-bg">{a.label}</Link>
          )}
          {a && a.type !== 'link' && (
            <Button size="sm" disabled={done} onClick={async () => { await applyCoachAction(a); await dismissRecommendation(rec.id); setDone(true); }}>
              {done ? 'Updated' : ACTION_LABEL[a.type]}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => dismissRecommendation(rec.id)}>{a && a.type !== 'link' ? 'Not now' : 'Got it'}</Button>
        </div>
      )}
    </article>
  );
}

