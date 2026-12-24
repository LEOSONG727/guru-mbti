// v24 게시 기록·토큰·이미지 보관 (Supabase, service_role 전용)
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const BUCKET = 'social';
export const MAX_ATTEMPTS = 3;

// 토큰은 service_role 키로 암호화해 둔다 (표만 보고는 쓸 수 없게)
const keyOf = (secret) => createHash('sha256').update(`13f-arcade-social:${secret}`).digest();
export function seal(plain, secret) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyOf(secret), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
}
export function unseal(sealed, secret) {
  try {
    const [iv, tag, body] = String(sealed).split('.').map((s) => Buffer.from(s, 'base64'));
    const d = createDecipheriv('aes-256-gcm', keyOf(secret), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(body), d.final()]).toString('utf8');
  } catch {
    return null; // 키가 바뀌었거나 값이 깨졌으면 비밀값에 적힌 토큰으로 돌아간다
  }
}

export function createSocialStore(supabase, { secret }) {
  const must = ({ data, error }, what) => {
    if (error) throw new Error(`[DB] ${what} 실패: ${error.message}`);
    return data;
  };
  return {
    async listPosts(channel) {
      return must(await supabase.from('social_posts').select('post_key, kind, template, guru_ids, status, attempts, created_at').eq('channel', channel).order('created_at', { ascending: false }).limit(400), 'social_posts 조회').reverse();
    },
    /** 올리기 전에 자리를 잡는다. 이미 올렸거나 올리는 중이면 null (두 번 올라가지 않게) */
    async claim(channel, post) {
      const row = { channel, post_key: post.key, kind: post.kind, template: post.template, guru_ids: post.guruIds, body: channel === 'x' ? post.xText : post.text, status: 'sending', attempts: 1 };
      const ins = await supabase.from('social_posts').insert(row).select('id, attempts');
      if (!ins.error) return ins.data[0];
      if (ins.error.code !== '23505') throw new Error(`[DB] social_posts insert 실패: ${ins.error.message}`);
      const prev = must(await supabase.from('social_posts').select('id, status, attempts').eq('channel', channel).eq('post_key', post.key), 'social_posts 조회')[0];
      if (!prev || prev.status !== 'failed' || prev.attempts >= MAX_ATTEMPTS) return null;
      const upd = must(
        await supabase.from('social_posts').update({ ...row, attempts: prev.attempts + 1, error: null }).eq('id', prev.id).eq('status', 'failed').eq('attempts', prev.attempts).select('id, attempts'),
        'social_posts 재시도',
      );
      return upd[0] || null;
    },
    async finish(id, patch) {
      must(await supabase.from('social_posts').update(patch).eq('id', id), 'social_posts 기록');
    },
    async uploadImage(key, png) {
      const name = `${key.replace(/[^a-z0-9-]+/gi, '_')}.png`;
      must(await supabase.storage.from(BUCKET).upload(name, png, { contentType: 'image/png', upsert: true, cacheControl: '31536000' }), '이미지 업로드');
      return supabase.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
    },
    async getToken(channel) {
      const row = must(await supabase.from('social_tokens').select('sealed, refreshed_at, expires_at').eq('channel', channel), 'social_tokens 조회')[0];
      const token = row ? unseal(row.sealed, secret) : null;
      return token ? { token, refreshedAt: row.refreshed_at, expiresAt: row.expires_at } : null;
    },
    async saveToken(channel, { token, expiresAt }, now = new Date()) {
      must(await supabase.from('social_tokens').upsert({ channel, sealed: seal(token, secret), expires_at: expiresAt, refreshed_at: now.toISOString() }), 'social_tokens 저장');
    },
  };
}
