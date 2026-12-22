import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { ErrorBoundary } from './components/ErrorBoundary';
import { UpdateBanner } from './components/UpdateBanner';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { TabLayout } from './components/TabBar';
import { Button, Empty, Spinner } from './components/ui';
import { useProfile } from './lib/hooks';
import { supabaseConfigured } from './lib/supabase';
import { Welcome } from './screens/Welcome';
import { Login, Register, ForgotPassword, ResetPassword } from './screens/Auth';

// Less-used screens load on demand; the service worker precaches them all,
// so they still open offline.
const Home = lazy(() => import('./screens/Home').then((m) => ({ default: m.Home })));
const Onboarding = lazy(() => import('./screens/Onboarding'));
const Planner = lazy(() => import('./screens/Planner'));
const WorkoutEditor = lazy(() => import('./screens/WorkoutEditor'));
const LiveGym = lazy(() => import('./screens/LiveGym'));
const Library = lazy(() => import('./screens/Library'));
const ExerciseDetail = lazy(() => import('./screens/ExerciseDetail'));
const Nutrition = lazy(() => import('./screens/Nutrition'));
const Scan = lazy(() => import('./screens/Scan'));
const NutritionSetup = lazy(() => import('./screens/NutritionSetup'));
const NutritionPlan = lazy(() => import('./screens/NutritionPlan'));
const NutritionWeek = lazy(() => import('./screens/NutritionWeek'));
const BodyGoals = lazy(() => import('./screens/BodyGoals'));
const Direction = lazy(() => import('./screens/Direction'));
const Projection = lazy(() => import('./screens/Projection'));
const Progress = lazy(() => import('./screens/Progress'));
const SessionDetail = lazy(() => import('./screens/SessionDetail'));
const ProfileScreen = lazy(() => import('./screens/Profile'));
const Recovery = lazy(() => import('./screens/Recovery'));
const Coach = lazy(() => import('./screens/Coach'));
const Comeback = lazy(() => import('./screens/Comeback'));
const Report = lazy(() => import('./screens/Report'));
const Achievements = lazy(() => import('./screens/Achievements'));
const Timeline = lazy(() => import('./screens/Timeline'));
const JournalList = lazy(() => import('./screens/Journal').then((m) => ({ default: m.JournalList })));
const JournalEditor = lazy(() => import('./screens/Journal').then((m) => ({ default: m.JournalEditor })));

function SetupNeeded() {
  return (
    <div className="mx-auto max-w-[480px]">
      <Empty
        icon="info"
        title="Connect a Supabase project"
        body="FORME needs VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local, fill in your project's values and restart. See README.md."
      />
    </div>
  );
}

/**
 * Signed-in, data ready and onboarded: otherwise sends the user to the right
 * step. Each route gets its own instance (key), so a guard never decides on
 * a profile read before the previous screen's save.
 */
function RequireReady({ children, allowNotOnboarded }: { children: ReactNode; allowNotOnboarded?: boolean }) {
  const { phase, userId, retryPrepare, signOut } = useAuth();
  const profile = useProfile(userId);
  const location = useLocation();
  if (phase === 'loading' || phase === 'preparing') return <Spinner label="Getting your training ready" />;
  if (phase === 'signed_out') return <Navigate to="/welcome" replace state={{ from: location.pathname }} />;
  if (phase === 'needs_connection')
    return (
      <Empty
        icon="offline"
        title="Connect once to finish setting up"
        body="We need to download your training data the first time you sign in on this device. After that, FORME works offline."
        action={
          <div className="flex flex-col gap-3">
            <Button onClick={retryPrepare}>Try again</Button>
            <Button variant="ghost" onClick={() => void signOut()}>Sign out</Button>
          </div>
        }
      />
    );
  if (profile === undefined) return <Spinner />;
  if (!allowNotOnboarded && !profile?.onboarded) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { phase, recovering } = useAuth();
  if (phase === 'loading') return <Spinner />;
  if (phase !== 'signed_out' && !recovering) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Resets the error boundary when the user navigates elsewhere. */
function ScreenBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

export default function App() {
  if (!supabaseConfigured) return <SetupNeeded />;
  return (
    <AuthProvider>
      <BrowserRouter>
        <main className="mx-auto min-h-dvh max-w-[520px]">
          <UpdateBanner />
          <ScreenBoundary>
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route path="/welcome" element={<PublicOnly><Welcome /></PublicOnly>} />
              <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
              <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
              <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/onboarding" element={<RequireReady key="onboarding" allowNotOnboarded><Onboarding /></RequireReady>} />
              <Route path="/live/:sessionId" element={<RequireReady key="live"><LiveGym /></RequireReady>} />
              <Route path="/workout/:workoutId" element={<RequireReady key="editor"><WorkoutEditor /></RequireReady>} />
              <Route path="/exercises/:slug" element={<RequireReady key="exercise"><ExerciseDetail /></RequireReady>} />
              <Route path="/progress/session/:sessionId" element={<RequireReady key="session"><SessionDetail /></RequireReady>} />
              <Route path="/nutrition/scan" element={<RequireReady key="scan"><Scan /></RequireReady>} />
              <Route path="/nutrition/setup" element={<RequireReady key="nutrition-setup"><NutritionSetup /></RequireReady>} />
              <Route path="/nutrition/plan" element={<RequireReady key="nutrition-plan"><NutritionPlan /></RequireReady>} />
              <Route path="/nutrition/week" element={<RequireReady key="nutrition-week"><NutritionWeek /></RequireReady>} />
              <Route path="/progress/body" element={<RequireReady key="body"><BodyGoals /></RequireReady>} />
              <Route path="/progress/goal" element={<RequireReady key="goal"><Direction /></RequireReady>} />
              <Route path="/progress/goal/estimate" element={<RequireReady key="goal-estimate"><Projection /></RequireReady>} />
              <Route path="/recovery" element={<RequireReady key="recovery"><Recovery /></RequireReady>} />
              <Route path="/journal" element={<RequireReady key="journal"><JournalList /></RequireReady>} />
              <Route path="/journal/:entryId" element={<RequireReady key="journal-entry"><JournalEditor /></RequireReady>} />
              <Route path="/coach" element={<RequireReady key="coach"><Coach /></RequireReady>} />
              <Route path="/comeback" element={<RequireReady key="comeback"><Comeback /></RequireReady>} />
              <Route path="/report" element={<RequireReady key="report"><Report /></RequireReady>} />
              <Route path="/achievements" element={<RequireReady key="achievements"><Achievements /></RequireReady>} />
              <Route path="/timeline" element={<RequireReady key="timeline"><Timeline /></RequireReady>} />
              <Route element={<RequireReady key="tabs"><TabLayout /></RequireReady>}>
                <Route index element={<Home />} />
                <Route path="/workout" element={<Planner />} />
                <Route path="/exercises" element={<Library />} />
                <Route path="/nutrition" element={<Nutrition />} />
                <Route path="/progress" element={<Progress />} />
                <Route path="/profile" element={<ProfileScreen />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          </ScreenBoundary>
        </main>
      </BrowserRouter>
    </AuthProvider>
  );
}
