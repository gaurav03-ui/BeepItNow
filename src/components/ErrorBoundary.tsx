import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Unexpected handheld system fault.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('BEEP ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--shell-bg)]">
          <div className="max-w-lg w-full pixel-shell-card p-6">
            <div className="lcd-screen p-5 space-y-4">
              <h2 className="font-pixel-display text-sm tracking-tight">
                SYSTEM FAULT // LCD RESET
              </h2>
              <p className="font-pixel-body text-xs leading-relaxed break-words">
                {this.state.message}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="pixel-btn px-4 py-2 bg-[#ff2e93] text-white font-pixel-display text-[11px] cursor-pointer"
              >
                REBOOT HANDHELD
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
