// v20.1: 월요일 요약 메일 회신("수신 거부" 등)이 받는 메일함이 있는 주소로 간다
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { createResendMailer, replyToFromEnv } from '../scripts/lib/alerts/mailer.js';
import { DEFAULT_REPLY_TO } from '../supabase/functions/alert-welcome/handler.js';
import { CONTACT_EMAIL } from '../src/lib/site.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('요약 메일 회신 주소', () => {
  it('따로 정하지 않으면 사이트 문의 주소이고, 웰컴 메일과 같다', () => {
    // GitHub Actions 는 없는 비밀값을 빈 문자열로 넘긴다
    for (const env of [{}, { ALERT_REPLY_TO: '' }, { ALERT_REPLY_TO: ' ' }]) expect(replyToFromEnv(env)).toBe(CONTACT_EMAIL);
    expect(CONTACT_EMAIL).toMatch(/^[^@\s]+@[^@\s]+$/);
    expect(CONTACT_EMAIL).not.toMatch(/@13farcade\.com$/); // 이 도메인에는 받는 메일함이 없다
    expect(DEFAULT_REPLY_TO).toBe(CONTACT_EMAIL);
    expect(replyToFromEnv({ ALERT_REPLY_TO: 'me@example.com' })).toBe('me@example.com');
  });

  it('실제 발송 요청에 reply_to 로 들어가고, 발송 스크립트가 이 값을 쓴다', async () => {
    let body;
    const fetchImpl = async (_url, init) => {
      body = JSON.parse(init.body);
      return new Response('{"id":"re_1"}');
    };
    const m = createResendMailer({ apiKey: 'k', from: '13F <alerts@13farcade.com>', replyTo: replyToFromEnv({ ALERT_REPLY_TO: '' }), fetchImpl });
    await m.send({ to: 'a@example.com', subject: 's', html: 'h', text: 't' });
    expect(body.reply_to).toBe(CONTACT_EMAIL);
    expect(fs.readFileSync(path.join(root, 'scripts/send_13f_alerts.js'), 'utf8')).toMatch(/replyTo: replyToFromEnv\(env\)/);
  });
});
