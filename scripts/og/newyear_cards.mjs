// v24 새해 카드 공유 이미지에 쓸 문구를 JSON 으로 뽑는다 (scripts/og/make_v24_og.py 입력)
//   node scripts/og/newyear_cards.mjs > /tmp/v24_cards.json
import { TYPE_CODES } from '../../src/lib/duo.js';
import { NEWYEAR, newYearCard } from '../../src/lib/newYear.js';
import { SHEEP_H, SHEEP_W, sheepCells } from '../../src/data/sheepSprite.js';

const person = (t) => ({ id: t.role.id, name: t.role.nameKr, frame: t.family.frame });
console.log(
  JSON.stringify({
    year: NEWYEAR.year,
    label: NEWYEAR.label,
    sheep: { w: SHEEP_W, h: SHEEP_H, cells: sheepCells() },
    cards: TYPE_CODES.map((c) => {
      const k = newYearCard(c);
      return { file: c, me: person(k.type), helper: person(k.helper), watch: k.watch };
    }),
  }),
);
