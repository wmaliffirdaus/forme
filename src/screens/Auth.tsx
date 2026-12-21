import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Field, Header, Notice, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { googleEnabled } from '../lib/supabase';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function AuthPage({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="pb-safe min-h-dvh">
      <Header back />
      <div className="px-6 pb-10 pt-2">
        <h1 className="text-[30px] font-semibold leading-tight">{title}</h1>
        <p className="mt-2 text-[15px] text-muted">{sub}</p>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}

function GoogleButton() {
  const { signInWithGoogle } = useAuth();
  const [error, setError] = useState<string | null>(null);
  if (!googleEnabled) return null;
  return (
    <>
      <div className="my-6 flex items-center gap-3 text-sm text-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
      <Button variant="secondary" block onClick={async () => setError(await signInWithGoogle())}>
        <Icon name="google" size={20} />
        Continue with Google
      </Button>
      {error && <p className="mt-3 text-sm text-alert">{error}</p>}
    </>
  );
}

export function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError('Enter a valid email address.');
    if (!password) return setError('Enter your password.');
    setBusy(true);
    setError(await signIn(email.trim(), password));
    setBusy(false);
  }

  return (
    <AuthPage title="Welcome back" sub="Sign in to continue your training.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Link to="/forgot-password" className="-mt-2 self-end py-2 text-sm text-muted hover:text-ink">
          Forgot password?
        </Link>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" size="lg" block disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <GoogleButton />
      <p className="mt-8 text-center text-[15px] text-muted">
        New to FORME?{' '}
        <Link to="/register" className="font-semibold text-ink underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthPage>
  );
}

export function Register() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Enter your name.');
    if (!EMAIL.test(email.trim())) return setError('Enter a valid email address.');
    if (password.length < 8) return setError('Use at least 8 characters for your password.');
    setBusy(true);
    const r = await signUp(name.trim().slice(0, 60), email.trim(), password);
    setBusy(false);
    if (r.error) return setError(r.error);
    if (r.confirm) setSentTo(email.trim());
  }

  if (sentTo)
    return (
      <AuthPage title="Check your email" sub={`We sent a confirmation link to ${sentTo}.`}>
        <Notice>Open the link on this device to finish creating your account. You can close this screen.</Notice>
        <Link to="/login" className="mt-6 flex h-12 items-center justify-center rounded-full border border-control font-semibold">
          Back to sign in
        </Link>
      </AuthPage>
    );

  return (
    <AuthPage title="Create your account" sub="Your plan, your history, on every device.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <Field label="Name" autoComplete="given-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" size="lg" block disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <GoogleButton />
      <p className="mt-8 text-center text-[15px] text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-ink underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthPage>
  );
}

export function ForgotPassword() {
  const { sendReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    const err = await sendReset(email.trim());
    setBusy(false);
    if (err) return setError(err);
    setSent(true);
  }

  return (
    <AuthPage title="Reset password" sub="We'll email you a link to choose a new password.">
      {sent ? (
        <Notice>If an account exists for {email.trim()}, a reset link is on its way. Open it on this device.</Notice>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" size="lg" block disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthPage>
  );
}

export function ResetPassword() {
  const { session, phase, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (phase === 'loading') return <Spinner />;
  if (!session)
    return (
      <AuthPage title="Link expired" sub="This reset link is no longer valid.">
        <Link to="/forgot-password" className="flex h-12 items-center justify-center rounded-full bg-lime font-semibold text-bg">
          Request a new link
        </Link>
      </AuthPage>
    );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError('Use at least 8 characters.');
    setBusy(true);
    const err = await updatePassword(password);
    setBusy(false);
    if (err) return setError(err);
    navigate('/', { replace: true });
  }

  return (
    <AuthPage title="Choose a new password" sub="You're signed in from your reset link.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <Field label="New password" type="password" autoComplete="new-password" hint="At least 8 characters." value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" size="lg" block disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </AuthPage>
  );
}
