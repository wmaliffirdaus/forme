import { Empty, Header, Notice, Spinner } from '../components/ui';
import { RecommendationCard } from '../components/RecommendationCard';
import { useCoach } from '../lib/useCoach';

export default function Coach() {
  const recs = useCoach();
  if (!recs) return <Spinner />;
  return (
    <div className="pb-10">
      <Header back title="Smart Coach" />
      <div className="px-6">
        <p className="mb-5 text-sm text-muted">
          The coach is rule-based: it applies simple, conservative training rules to your own workouts and check-ins, on this device. It never changes your plan by itself and never suggests more than one small step at a time.
        </p>
        {recs.length === 0 ? (
          <Empty icon="check" title="Nothing to change" body="Your plan fits your recent training. Keep going as planned; new suggestions appear as you log workouts." />
        ) : (
          <div className="flex flex-col gap-3">
            {recs.map((r) => <RecommendationCard key={r.id} rec={r} />)}
          </div>
        )}
        <div className="mt-6">
          <Notice>The coach follows simple, conservative training rules. It is not medical advice. Stop any exercise that causes pain.</Notice>
        </div>
      </div>
    </div>
  );
}
