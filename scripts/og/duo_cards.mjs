// v23 공유 카드 이미지에 쓸 문구를 JSON 으로 뽑는다 (scripts/og/make_v23_og.py 입력)
//   node scripts/og/duo_cards.mjs > /tmp/v23_cards.json
import { TYPE_CODES, allDuoPairs, buildDuo, duoSlug } from '../../src/lib/duo.js';
import { shareTypeInfo } from '../../src/lib/mbtiShare.js';

const person = (t) => ({ id: t.role.id, name: `${t.role.nameKr}형`, type: t.name, code: t.code, frame: t.family.frame, color: t.family.color, onColor: t.family.onColor });
console.log(
  JSON.stringify({
    invites: TYPE_CODES.map((c) => ({ file: c, ...person(shareTypeInfo(c)) })),
    pairs: allDuoPairs().map(([a, b]) => {
      const d = buildDuo(a, b);
      return { file: duoSlug(a, b), a: person(d.a), b: person(d.b), score: d.score, grade: d.tier.grade, title: d.tier.title, color: d.tier.color, onColor: d.tier.onColor };
    }),
  }),
);
