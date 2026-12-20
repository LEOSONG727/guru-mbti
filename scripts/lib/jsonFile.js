// JSON 파일 읽기: 파일이 없으면 조용히 null, 있는데 깨졌으면 경고를 남기고 null
// (예전에는 둘 다 조용히 null 이라, 데이터 파일이 깨져도 빌드·동기화 로그에 아무 흔적이 없었다)
import { readFile } from 'node:fs/promises';

export async function readJsonIfExists(filePath, { logger = console, label = filePath } = {}) {
  let text;
  try {
    text = await readFile(filePath, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    logger.warn?.(`[json] ${label} 읽기 실패: ${err?.message || err}`);
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    logger.warn?.(`[json] ${label} JSON 형식 오류 — 없는 것으로 보고 진행: ${err?.message || err}`);
    return null;
  }
}
