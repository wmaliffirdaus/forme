import { NavLink, Outlet } from 'react-router';
import { Icon, type IconName } from './Icon';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/workout', label: 'Workout', icon: 'dumbbell' },
  { to: '/exercises', label: 'Exercises', icon: 'book' },
  { to: '/progress', label: 'Progress', icon: 'chart' },
  { to: '/profile', label: 'Profile', icon: 'user' }
];

export function TabLayout() {
  return (
    <>
      <main className="pb-[calc(84px+env(safe-area-inset-bottom))]">
        <Outlet />
      </main>
      <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-hair bg-bg/95 backdrop-blur">
        <ul className="mx-auto flex h-[68px] max-w-[520px] items-stretch justify-around px-2">
          {TABS.map((t) => (
            <li key={t.to} className="flex-1">
              <NavLink
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  `flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-lime' : 'text-muted hover:text-ink'}`
                }
              >
                <Icon name={t.icon} />
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
