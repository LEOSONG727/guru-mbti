// v25 운영 알림: 문제 하나 = 이슈 하나. 이슈는 저장소 주인에게 배정한다 → GitHub 이 메일·앱으로 알린다.
//   GitHub 의 '예약 실행 실패' 메일은 일정을 마지막으로 고친 계정에만 가고, 계정 설정으로 꺼져 있을 수 있어 따로 둔다.
const API = 'https://api.github.com';

export function createIssueClient({ token, repo, fetchImpl = globalThis.fetch }) {
  if (!token || !/^[^/]+\/[^/]+$/.test(repo || '')) throw new Error('GITHUB_TOKEN 과 GITHUB_REPOSITORY 가 필요합니다');
  const call = async (method, path, body) => {
    const res = await fetchImpl(`${API}/repos/${repo}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`GitHub ${method} ${path}: HTTP ${res.status}`);
    return res.status === 204 ? null : res.json();
  };
  return {
    owner: repo.split('/')[0],
    // 이 워크플로가 연 이슈만 본다 (남이 같은 제목으로 연 이슈는 건드리지 않는다)
    listOpen: async () => (await call('GET', '/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100')).filter((i) => !i.pull_request),
    create: (body) => call('POST', '/issues', body),
    update: (number, body) => call('PATCH', `/issues/${number}`, body),
    comment: (number, body) => call('POST', `/issues/${number}/comments`, { body }),
  };
}

const markOf = (signature) => `<!-- ops:${signature} -->`;

/**
 * 문제가 있으면 이슈를 열거나 내용을 고치고, 없으면 닫는다.
 * signature 가 그대로면 본문만 고친다 (같은 문제로 매일 알림이 가지 않게). 문제가 달라지면 댓글로 알린다.
 * @returns {'opened'|'changed'|'same'|'closed'|'none'}
 */
export async function syncIssue(client, { title, body = null, signature = '' }) {
  const open = (await client.listOpen()).find((i) => i.title === title);
  if (!body) {
    if (!open) return 'none';
    await client.comment(open.number, '정상으로 돌아왔습니다. 자동으로 닫습니다.');
    await client.update(open.number, { state: 'closed', state_reason: 'completed' });
    return 'closed';
  }
  const full = `${body}\n\n${markOf(signature)}`;
  if (!open) {
    await client.create({ title, body: full, assignees: [client.owner] });
    return 'opened';
  }
  const same = String(open.body || '').includes(markOf(signature));
  await client.update(open.number, { body: full });
  if (!same) await client.comment(open.number, body);
  return same ? 'same' : 'changed';
}
