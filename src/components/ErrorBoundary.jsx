import React from 'react';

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
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-6 text-center shadow-sm">
          <h2 className="text-lg font-extrabold text-zinc-900 mb-2">화면을 불러오는 중 문제가 생겼어요</h2>
          <p className="text-sm text-zinc-600 mb-5">
            일시적인 네트워크 오류이거나 새 버전이 배포되었을 수 있습니다. 새로고침하거나 홈으로 이동해 주세요.
          </p>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-sm font-bold hover:bg-zinc-800 transition-colors"
            >
              새로고침
            </button>
            <button
              type="button"
              onClick={this.handleHome}
              className="px-4 py-2 rounded-xl bg-zinc-100 text-zinc-800 border border-zinc-200 text-sm font-bold hover:bg-zinc-200 transition-colors"
            >
              홈으로
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
