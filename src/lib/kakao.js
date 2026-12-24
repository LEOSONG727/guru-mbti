// v23 카카오톡 공유 (Kakao JavaScript SDK v2)
//   VITE_KAKAO_JS_KEY(카카오 디벨로퍼스 앱의 JavaScript 키)가 있으면 "카카오톡" 버튼이 카드 메시지를 보낸다.
//   키가 없으면 휴대폰 공유창(카카오톡 포함)이나 링크 복사로 대신한다.
//   키는 공개돼도 되는 값이고, 카카오 콘솔에 등록한 도메인(https://13farcade.com)에서만 동작한다.
export const KAKAO_JS_KEY = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_KAKAO_JS_KEY) || '';
const SDK_URL = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.2/kakao.min.js';
const SDK_INTEGRITY = 'sha384-zt/G7/KfaRQ9dT/QIkS0ujMtzouJqzuSJcXVQu50x0rl/+mD1dc70AeOejVbMD9E';

export const isKakaoConfigured = (key = KAKAO_JS_KEY) => /^[0-9a-f]{32}$/i.test(String(key || ''));

let loading = null;
/** SDK 를 한 번만 불러와 초기화한다. 실패하면 null */
export function loadKakao(key = KAKAO_JS_KEY, doc = typeof document === 'undefined' ? null : document) {
  if (!isKakaoConfigured(key) || !doc) return Promise.resolve(null);
  if (!loading) {
    loading = new Promise((resolve) => {
      const ready = () => {
        const K = doc.defaultView?.Kakao;
        try {
          if (K && !K.isInitialized()) K.init(key);
          resolve(K?.isInitialized() ? K : null);
        } catch {
          resolve(null);
        }
      };
      if (doc.defaultView?.Kakao) return ready();
      const s = doc.createElement('script');
      s.src = SDK_URL;
      s.integrity = SDK_INTEGRITY;
      s.crossOrigin = 'anonymous';
      s.async = true;
      s.onload = ready;
      s.onerror = () => {
        loading = null; // 다음에 누르면 다시 시도
        resolve(null);
      };
      doc.head.appendChild(s);
      return undefined;
    });
  }
  return loading;
}

/** 카카오 피드 메시지 모양 */
export function kakaoFeed({ title, description = '', imageUrl, url, buttonTitle = '나도 해 보기' }) {
  const link = { mobileWebUrl: url, webUrl: url };
  return {
    objectType: 'feed',
    content: { title: String(title).slice(0, 200), description: String(description).slice(0, 200), imageUrl, imageWidth: 1200, imageHeight: 630, link },
    buttons: [{ title: buttonTitle, link }],
  };
}

/** @returns {Promise<boolean>} 카카오톡 공유 창을 열었는지 */
export async function shareKakao(message, key = KAKAO_JS_KEY) {
  const K = await loadKakao(key);
  if (!K?.Share) return false;
  try {
    K.Share.sendDefault(kakaoFeed(message));
    return true;
  } catch {
    return false;
  }
}
