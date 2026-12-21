import { Icon } from './Icon';
import type { RecoveryAdvice } from '../domain/analytics';

export function AdviceCard({ advice }: { advice: RecoveryAdvice }) {
  const icon = advice.level === 'ready' ? 'check' : advice.level === 'easy' ? 'info' : 'moon';
  return (
    <div className={`flex gap-3 rounded-[20px] border bg-surface p-4 ${advice.level === 'ready' ? 'border-lime/40' : 'border-line'}`} role="status">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised ${advice.level === 'ready' ? 'text-lime' : 'text-ink'}`}>
        <Icon name={icon} size={20} />
      </span>
      <div>
        <p className="font-semibold">{advice.title}</p>
        <p className="mt-1 text-sm text-muted">{advice.body}</p>
      </div>
    </div>
  );
}
