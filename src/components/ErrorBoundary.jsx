import React from 'react';
import { claimReload, isStaleChunkError } from '../lib/staleChunk.js';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, prevResetKey: props.resetKey };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.prevResetKey) {
      return {
        hasError: state.hasError ? false : state.hasError,
        prevResetKey: props.resetKey,
      };
    }
    return null;
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
    if (isStaleChunkError(error) && claimReload()) this.handleReload();
  }

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  handleHome = () => {
    this.setState({ hasError: false });
    if (typeof this.props.onHome === 'function') {
      this.props.onHome();
    } else if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-[50vh] flex items-center justify-center px-4 py-12" role="alert">
        <div className="arcade-card max-w-md w-full overflow-hidden">
          <div className="arcade-bar">
            <span className="font-arcade text-[11px] text-arcade-gold">SYSTEM ERROR</span>
            <span className="font-arcade text-[10px] text-zinc-400">13F ARCADE</span>
          </div>
          <div className="p-6 text-center space-y-4">
            <h2 className="text-lg font-black text-zinc-900 break-keep">화면을 불러오는 중 문제가 생겼어요</h2>
            <p className="text-sm font-medium text-zinc-600 break-keep">
              일시적인 네트워크 오류이거나 새 버전이 배포되었을 수 있습니다. 새로고침하거나 홈으로 이동해 주세요.
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="arcade-btn h-10 px-4 bg-arcade-ink text-arcade-gold text-sm"
              >
                새로고침
              </button>
              <button
                type="button"
                onClick={this.handleHome}
                className="arcade-btn h-10 px-4 bg-white text-zinc-900 text-sm"
              >
                홈으로
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
