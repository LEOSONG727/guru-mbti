// 투자 MBTI 16유형 공유 카드 이미지용 데이터 (scripts/og/make_mbti_og.py 가 읽는다)
//   node scripts/og/mbti_types.mjs > /tmp/mbti_types.json
import { mbtiShareTypes } from '../../src/lib/mbtiShare.js';

console.log(JSON.stringify(mbtiShareTypes(), null, 1));
