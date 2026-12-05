import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface State { failed: boolean }

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
    state: State = { failed: false };

    static getDerivedStateFromError(): State {
        return { failed: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('[ui]', error, info.componentStack);
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
                <div>
                    <h1 style={{ fontSize: '1.5rem', marginBottom: '.75rem' }}>Something went wrong</h1>
                    <p style={{ opacity: 0.7, marginBottom: '1.25rem' }}>Please reload the page. If it keeps happening, email sivaai2787@gmail.com.</p>
                    <button onClick={() => window.location.reload()} style={{ padding: '.75rem 1.5rem', borderRadius: 999, border: '1px solid currentColor', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>Reload</button>
                </div>
            </main>
        );
    }
}