// v25: 배포 뒤 옛 화면을 켜 둔 사람을 위한 복구
//   데이터 동기화로 하루 네다섯 번 다시 배포된다. 그 전에 열어 둔 화면에서 다른 메뉴를 누르면
//   옛 이름의 파일을 찾다가 실패해 'SYSTEM ERROR' 화면이 떴다 → 한 번은 스스로 새로고침해 새 버전을 받는다.
const KEY = 'arcade.reloadedAt';
const AGAIN_AFTER_MS = 60000;

const PATTERN = /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Loading chunk .+ failed|Unable to preload CSS/i;

export const isStaleChunkError = (err) => PATTERN.test(String(err?.message || err || ''));

/** 새로고침해도 되는지. 1분 안에 이미 한 번 했다면(인터넷 끊김 등) 되풀이하지 않고 안내 화면을 보여 준다 */
export function claimReload({ storage, now = Date.now() } = {}) {
  try {
    const s = storage || window.sessionStorage;
    if (now - Number(s.getItem(KEY) || 0) < AGAIN_AFTER_MS) return false;
    s.setItem(KEY, String(now));
    return true;
  } catch {
    return false; // 저장소를 못 쓰면 되풀이를 막을 수 없으니 자동으로 하지 않는다
  }
}
