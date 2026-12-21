import { Component, type ReactNode } from 'react';

interface State { error: Error | null }

const isChunkError = (e: Error) => /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i.test(e.message);

/**
 * Catches a screen that fails to render or load, so one broken screen never
 * blanks the app. Users see a plain message, never a stack trace. Saved data
 * is in IndexedDB and is unaffected.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    // Navigating away clears the error.
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  componentDidCatch(error: Error) {
    console.error('[FORME] screen failed:', error.message);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = isChunkError(error);
    return (
      <div role="alert" className="flex min-h-[70dvh] flex-col items-center justify-center px-8 text-center">
        <h1 className="text-xl font-semibold">{chunk ? "This screen couldn't load" : 'Something went wrong'}</h1>
        <p className="mt-2 text-muted">
          {chunk
            ? 'You may be offline, or FORME was just updated. Your workouts are saved on this device.'
            : 'Your workouts are saved on this device. Reloading usually fixes this.'}
        </p>
        <div className="mt-6 flex gap-3">
          <button type="button" className="h-12 rounded-full bg-lime px-6 font-semibold text-bg" onClick={() => window.location.reload()}>Reload</button>
          <button type="button" className="h-12 rounded-full border border-control px-6 font-semibold" onClick={() => window.location.assign('/')}>Go home</button>
        </div>
      </div>
    );
  }
}
