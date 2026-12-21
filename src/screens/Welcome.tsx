import { Link } from 'react-router';

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`font-display text-[22px] font-bold tracking-[0.18em] ${className}`}>
      FORM<span className="text-lime">E</span>
    </span>
  );
}

export function Welcome() {
  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col px-6">
      <div className="pt-8">
        <Logo />
      </div>
      <div className="flex flex-1 flex-col justify-end pb-10">
        <div aria-hidden className="mb-10 flex items-end gap-2">
          {[38, 52, 46, 64, 58, 78, 92].map((h, i) => (
            <span key={i} className={`w-full rounded-full ${i === 6 ? 'bg-lime' : 'bg-raised'}`} style={{ height: h }} />
          ))}
        </div>
        <h1 className="text-[40px] font-semibold leading-[1.05]">
          Simple training.
          <br />
          <span className="text-muted">Meaningful progress.</span>
        </h1>
        <p className="mt-4 max-w-[320px] text-[16px] text-muted">
          Plan your week, log every set in the gym, and come back to training at your own pace.
        </p>
      </div>
      <div className="flex flex-col gap-3 pb-6">
        <Link to="/register" className="flex h-14 items-center justify-center rounded-full bg-lime text-[17px] font-semibold text-bg hover:bg-lime-hi">
          Create account
        </Link>
        <Link to="/login" className="flex h-14 items-center justify-center rounded-full border border-control text-[17px] font-semibold hover:bg-raised">
          Sign in
        </Link>
      </div>
    </div>
  );
}
