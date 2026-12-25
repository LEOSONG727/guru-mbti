// v23 공유 버튼 묶음: 카카오톡(키가 없으면 휴대폰 공유창) · X · 링크 복사 · 스토리 이미지
import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';
import { buildShareUrl, copyShareText, openXShare, shareNative } from '../lib/share.js';
import { isKakaoConfigured, loadKakao, shareKakao } from '../lib/kakao.js';

function KakaoLogo({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="#191600">
      <path d="M12 3C6.48 3 2 6.54 2 10.9c0 2.8 1.86 5.27 4.66 6.67l-.95 3.5c-.09.32.27.57.55.39l4.17-2.76c.51.05 1.04.08 1.57.08 5.52 0 10-3.54 10-7.88S17.52 3 12 3z" />
    </svg>
  );
}

function XGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

/**
 * @param text      공유 글 (주소는 따로)
 * @param url       (source) => 주소. source: kakao | x | share_sheet | copy_link | story
 * @param kakao     { title, description, imageUrl, buttonTitle }
 * @param story     { spec: () => 스토리 카드 내용, filename }
 * @param onShare   (channel) => void 집계용
 * @param primary   첫 버튼 문구 (예: '친구에게 궁합 신청')
 */
export function ShareBar({ title, text, url, kakao = null, story = null, onShare = () => {}, primary = '공유하기', testId = 'share-bar', align = 'center' }) {
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const kakaoOn = Boolean(kakao) && isKakaoConfigured();

  // 누르는 순간 카카오톡이 바로 열리도록 SDK 를 미리 받아 둔다
  useEffect(() => {
    if (kakaoOn) loadKakao();
    return () => clearTimeout(timer.current);
  }, [kakaoOn]);

  const flash = (msg) => {
    setNote(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(null), 3000);
  };

  async function copy() {
    const ok = await copyShareText(`${text}\n${url('copy_link')}`);
    flash(ok ? '링크를 복사했어요. 단톡방에 붙여 넣어 보세요.' : '복사하지 못했어요. 주소창의 링크를 복사해 주세요.');
    if (ok) onShare('copy_link');
  }

  async function sheet() {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const ok = await shareNative({ title, text, url: url('share_sheet') });
      if (ok) onShare('share_sheet');
      return; // 창을 닫은 것도 여기서 끝낸다 (복사로 넘기지 않는다)
    }
    await copy();
  }

  async function onKakao() {
    const ok = await shareKakao({ ...kakao, url: url('kakao') });
    if (ok) onShare('kakao');
    else await sheet();
  }

  function onX() {
    openXShare({ text, url: url('x') });
    onShare('x');
  }

  async function onStory() {
    if (busy) return;
    setBusy(true);
    const { shareStory } = await import('../lib/storyCard.js');
    const r = await shareStory(story.spec(), { filename: story.filename });
    setBusy(false);
    if (r === 'saved') flash('세로 이미지를 저장했어요. 인스타 스토리에 올려 보세요.');
    if (r === 'failed') flash('이미지를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    if (r === 'saved' || r === 'shared') onShare('story');
  }

  return (
    <div className="space-y-2.5" data-testid={testId}>
      <div className={`grid grid-cols-3 gap-2.5 sm:flex sm:flex-wrap ${align === 'center' ? 'sm:justify-center' : ''}`}>
        {kakaoOn ? (
          <button type="button" onClick={onKakao} className="arcade-btn col-span-3 h-12 px-5 text-[15px] sm:text-[14px] text-[#191600]" style={{ background: '#FEE500' }} data-testid={`${testId}-kakao`}>
            <KakaoLogo /> {primary === '공유하기' ? '카카오톡으로 보내기' : primary}
          </button>
        ) : (
          <button type="button" onClick={sheet} className="arcade-btn col-span-3 h-12 px-5 bg-arcade-rose text-white text-[15px] sm:text-[14px]" data-testid={`${testId}-sheet`}>
            <Icon name="share-2" size={16} /> {primary}
          </button>
        )}
        {story && (
          <button type="button" onClick={onStory} disabled={busy} className="arcade-btn h-12 px-2 sm:px-4 bg-arcade-gold text-zinc-900 text-[13.5px] disabled:opacity-60" data-testid={`${testId}-story`}>
            <Icon name="smartphone" size={15} /> {busy ? '만드는 중' : '스토리용'}<span className="hidden sm:inline">{busy ? '' : '이미지'}</span>
          </button>
        )}
        <button type="button" onClick={onX} className="arcade-btn h-12 px-2 sm:px-4 bg-arcade-ink text-white text-[13.5px]" data-testid={`${testId}-x`} aria-label="X에 공유">
          <XGlyph /> X
        </button>
        <button type="button" onClick={copy} className="arcade-btn h-12 px-2 sm:px-4 bg-white text-zinc-900 text-[13.5px]" data-testid={`${testId}-copy`}>
          <Icon name="external-link" size={15} /> 링크 복사
        </button>
      </div>
      <p className={`text-[12.5px] font-bold text-zinc-700 empty:hidden ${align === 'center' ? 'text-center' : ''}`} role="status" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

/**
 * v27 작은 공유 버튼: 휴대폰은 공유창(카카오톡 포함), 컴퓨터는 링크 복사.
 * 받은 사람에게는 그 페이지 숫자로 그린 카드가 보인다 (배포 때 만드는 og/c 이미지).
 */
export function ShareChip({ title, text = title, path, campaign, className = '' }) {
  const [done, setDone] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function onClick() {
    const link = (source) => buildShareUrl(path, { source, campaign });
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await shareNative({ title, text, url: link('share_sheet') });
      return;
    }
    const ok = await copyShareText(`${text}\n${link('copy_link')}`);
    setDone(ok ? '링크 복사됨' : '복사 실패');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(''), 2500);
  }
  return (
    <button type="button" onClick={onClick} className={`arcade-btn h-8 px-2.5 bg-white text-zinc-900 text-[12px] whitespace-nowrap ${className}`} data-testid="share-chip">
      <Icon name="share-2" size={13} /> <span role="status" aria-live="polite">{done || '공유'}</span>
    </button>
  );
}

export default ShareBar;
