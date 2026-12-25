import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export interface TabErrorBoundaryProps {
  tabLabel: string;
  darkMode?: boolean;
  onReset?: () => void;
  children: React.ReactNode;
  resetKey?: string | number;
}

interface TabErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
  prevResetKey?: string | number;
}

export class TabErrorBoundary extends React.Component<TabErrorBoundaryProps, TabErrorBoundaryState> {
  state: TabErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
    prevResetKey: this.props.resetKey,
  };

  static getDerivedStateFromProps(
    props: TabErrorBoundaryProps,
    state: TabErrorBoundaryState
  ): Partial<TabErrorBoundaryState> | null {
    if (props.resetKey !== state.prevResetKey) {
      return { hasError: false, errorMessage: null, prevResetKey: props.resetKey };
    }
    return null;
  }

  static getDerivedStateFromError(error: Error): Partial<TabErrorBoundaryState> {
    return { hasError: true, errorMessage: error?.message ?? 'Unexpected display problem.' };
  }

  componentDidCatch(error: Error) {
    this.setState({ hasError: true, errorMessage: error?.message ?? 'Unexpected display problem.' });
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    const dark = this.props.darkMode === true;
    return (
      <div
        role="alert"
        className={`flex min-h-[240px] items-center justify-center p-6 ${
          dark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'
        }`}
      >
        <div
          className={`w-full max-w-md rounded-2xl border p-6 text-center shadow-sm transition-colors ${
            dark ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <div
            className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl ${
              dark ? 'bg-amber-950 text-amber-300' : 'bg-amber-100 text-amber-700'
            }`}
          >
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-[15px] font-bold">{this.props.tabLabel} hit a snag</h2>
          <p className={`mt-2 text-[13px] leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            This workspace ran into a display snag — your Review Queue and drafts are safe.
          </p>
          {this.state.errorMessage ? (
            <p
              className={`mt-3 break-words rounded-lg px-3 py-2 text-[12px] ${
                dark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {this.state.errorMessage}
            </p>
          ) : null}
          <button
            type="button"
            onClick={this.handleReload}
            className={`mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors ${
              dark
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reload workspace
          </button>
        </div>
      </div>
    );
  }
}

export default TabErrorBoundary;
