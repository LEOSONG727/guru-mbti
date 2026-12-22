// v9: 알림 메일 수신 거부 (/unsubscribe?t=토큰). 메일 보안 검사기가 링크를 미리 열어도 해지되지 않게 버튼을 눌러야 처리한다.
import React, { useState } from 'react';
import { unsubscribeAlert, isUnsubscribeToken, UNSUBSCRIBE_MESSAGES } from '../lib/alerts.js';
import { clearSubscribed } from '../lib/alertCta.js';
import { supabase } from '../utils/supabase.js';
import { navigate } from '../lib/router.js';

export function UnsubscribePage({ token, client = supabase }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(isUnsubscribeToken(token) ? null : { status: 'invalid', message: UNSUBSCRIBE_MESSAGES.invalid });

  async function onClick() {
    if (busy) return;
    setBusy(true);
    const r = await unsubscribeAlert({ client, token });
    if (r.status === 'done' || r.status === 'notFound') clearSubscribed();
    setResult(r);
    setBusy(false);
  }

  const finished = result && result.status !== 'unavailable';
  return (
    <section className="arcade-card p-6 max-w-xl mx-auto space-y-4" data-testid="unsubscribe-page">
      <h1 className="text-[20px] font-black text-zinc-900">13F 알림 메일 수신 거부</h1>
      {!finished && (
        <>
          <p className="text-[14px] text-zinc-700 leading-relaxed break-keep">
            버튼을 누르면 더 이상 13F 공시 알림 메일을 보내지 않고, 신청할 때 남긴 이메일 주소도 바로 삭제해요.
          </p>
          <button type="button" onClick={onClick} disabled={busy} className="arcade-btn h-11 px-5 bg-arcade-rose text-white text-[14px] disabled:opacity-70">
            {busy ? '처리 중…' : '수신 거부하기'}
          </button>
        </>
      )}
      {result && (
        <p role="status" className="rounded-lg border-2 border-arcade-ink px-3 py-2 text-[13px] font-bold break-keep bg-arcade-cream text-zinc-900">
          {result.message}
        </p>
      )}
      <button type="button" onClick={() => navigate('home')} className="underline text-[13px] font-bold text-zinc-900">
        홈으로 가기
      </button>
    </section>
  );
}
