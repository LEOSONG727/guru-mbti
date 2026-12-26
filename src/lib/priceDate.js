// ─────────────────────────────────────────────────────────────
// 주가 스냅샷이 "언제 가격"인지 (순수 함수)
//   수집 시각(updatedAt, UTC)을 뉴욕 시간으로 바꿔 장중 가격인지, 며칠 종가인지 정한다.
//   v30: 뉴욕증권거래소 휴장일도 뺀다 (성탄절에 받은 값이 '12월 25일 종가'로 적히던 문제). 해가 바뀌면 목록을 더한다.
// ─────────────────────────────────────────────────────────────
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
const OPEN_MIN = 9 * 60 + 30;
const CLOSE_MIN = 16 * 60;
const DAY = 86400000;
/** 뉴욕증권거래소 휴장일 (https://www.nyse.com/markets/hours-calendars) */
export const NYSE_HOLIDAYS = new Set(['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);

/**
 * @param prices { updatedAt } 가격 스냅샷 (없거나 시각이 잘못되면 null)
 * @returns {{ label: string, date: string, intraday: boolean } | null}
 *   label 예: '12월 18일 종가' · '12월 18일 장중' (미국 날짜)
 */
export function priceAsOf(prices) {
  const at = new Date(prices?.updatedAt || NaN);
  if (Number.isNaN(at.getTime())) return null;
  const part = Object.fromEntries(NY.formatToParts(at).map((p) => [p.type, Number(p.value)]));
  let day = Date.UTC(part.year, part.month - 1, part.day);
  const minutes = part.hour * 60 + part.minute;
  const isOpenDay = (t) => ![0, 6].includes(new Date(t).getUTCDay()) && !NYSE_HOLIDAYS.has(new Date(t).toISOString().slice(0, 10));
  const intraday = isOpenDay(day) && minutes >= OPEN_MIN && minutes < CLOSE_MIN;
  if (!intraday && !(isOpenDay(day) && minutes >= CLOSE_MIN)) {
    do day -= DAY;
    while (!isOpenDay(day)); // 개장 전·주말에 받은 값은 직전 거래일 종가
  }
  const d = new Date(day);
  return {
    label: `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${intraday ? '장중' : '종가'}`,
    date: d.toISOString().slice(0, 10),
    intraday,
  };
}
