import { Component, type ReactNode } from 'react';
import { resetLocalStorage } from '../db/db';

/** Shows what went wrong (instead of a blank white page) if the app crashes while drawing. */
export class CrashBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', color: '#2b2118', background: '#f3ebda', minHeight: '100dvh' }}>
        <h1 style={{ fontSize: 22 }}>Paper Lantern hit a snag</h1>
        <p style={{ marginTop: 8 }}>Please send a screenshot of this screen. Your books are safe.</p>
        <pre style={{ marginTop: 12, whiteSpace: 'pre-wrap', fontSize: 13 }}>{String(error.stack || error.message).slice(0, 1500)}</pre>
        <button style={{ marginTop: 16, padding: '12px 20px', fontSize: 16 }} onClick={() => location.reload()}>
          Try again
        </button>
        {/(cursor|IDB|IndexedDB|UnknownError|NotFoundError|database|storage)/i.test(String(error.message) + error.name) && (
          <p style={{ marginTop: 24 }}>
            <button
              style={{ padding: '10px 16px', fontSize: 14 }}
              onClick={() => {
                if (confirm('Erase Paper Lantern’s storage on this phone and start fresh? Books saved only on this phone will be lost; books in a shared library come back when you join it again.')) void resetLocalStorage();
              }}
            >
              Reset storage on this phone
            </button>
          </p>
        )}
      </div>
    );
  }
}
