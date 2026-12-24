// v23 예측 게임 첫 시즌 문제 (2026년 4분기). 2026-09-30 기준 실제 13F 로 buildPredictSeason() 이 만든 결과를 고정했다.
// 다음 시즌부터는 scripts/run_predict.js 가 동기화 뒤에 만들어 predict_seasons 테이블에 넣는다.
// 화면은 테이블을 먼저 읽고, 테이블이 없거나 못 읽을 때만 이 파일을 쓴다.
// 마이그레이션(20261224010000_growth_games_v23.sql)의 첫 시즌 행과 같아야 한다 (테스트로 확인).
export const FIRST_SEASON = {
  id: '2026Q4',
  period: '2026-12-31',
  questions: [
    {
      id: 'q1',
      type: 'new_count',
      guruId: 'warren-buffett',
      short: '버핏의 새 종목',
      title: '워런 버핏은 4분기에 새 종목을 몇 개 샀을까?',
      hint: '3분기에는 새로 산 종목이 1개였어요 (벤딩 스푼스).',
      choices: [
        {
          key: '0',
          label: '0개'
        },
        {
          key: '1',
          label: '1개'
        },
        {
          key: '2',
          label: '2개'
        },
        {
          key: '3+',
          label: '3개 이상'
        }
      ]
    },
    {
      id: 'q2',
      type: 'top_holding',
      guruId: 'nps',
      short: '국민연금 1위 종목',
      title: '4분기 말, 국민연금이 가장 크게 담은 미국주식은?',
      hint: '3분기 말에는 1위 엔비디아 7.3%, 2위 애플 6.6%, 3위 알파벳 5.1%였어요.',
      choices: [
        {
          key: 'NVDA',
          label: '엔비디아'
        },
        {
          key: 'AAPL',
          label: '애플'
        },
        {
          key: 'GOOGL',
          label: '알파벳'
        },
        {
          key: 'OTHER',
          label: '다른 종목'
        }
      ]
    },
    {
      id: 'q3',
      type: 'action',
      guruId: 'stanley-druckenmiller',
      ticker: 'NTRA',
      short: '드러켄밀러의 나테라',
      title: '스탠리 드러켄밀러는 4분기에 나테라를 어떻게 했을까?',
      hint: '3분기에는 거의 그대로 뒀어요. 3분기 말 비중은 31.5%예요. 주식 수가 1% 넘게 바뀌어야 늘림·줄임으로 봐요.',
      choices: [
        {
          key: 'up',
          label: '더 샀다'
        },
        {
          key: 'same',
          label: '거의 그대로'
        },
        {
          key: 'down',
          label: '일부 팔았다'
        },
        {
          key: 'exit',
          label: '전부 팔았다'
        }
      ]
    },
    {
      id: 'q4',
      type: 'action',
      guruId: 'bill-ackman',
      ticker: 'MSFT',
      short: '애크먼의 마이크로소프트',
      title: '빌 애크먼은 4분기에 마이크로소프트를 어떻게 했을까?',
      hint: '3분기에는 일부 팔았어요. 3분기 말 비중은 6.8%예요. 주식 수가 1% 넘게 바뀌어야 늘림·줄임으로 봐요.',
      choices: [
        {
          key: 'up',
          label: '더 샀다'
        },
        {
          key: 'same',
          label: '거의 그대로'
        },
        {
          key: 'down',
          label: '일부 팔았다'
        },
        {
          key: 'exit',
          label: '전부 팔았다'
        }
      ]
    },
    {
      id: 'q5',
      type: 'top_buy',
      short: '거장 최다 매수',
      title: '4분기에 가장 많은 거장이 산 종목은?',
      hint: '3분기에는 메타 플랫폼스 10곳, 엔비디아 10곳, TSMC 9곳 순이었어요. 초대형 퀀트와 연기금은 빼고 세요. 공동 1위는 모두 정답이에요.',
      choices: [
        {
          key: 'META',
          label: '메타 플랫폼스'
        },
        {
          key: 'NVDA',
          label: '엔비디아'
        },
        {
          key: 'TSM',
          label: 'TSMC'
        },
        {
          key: 'OTHER',
          label: '다른 종목'
        }
      ]
    }
  ],
  tiebreak: {
    guruId: 'warren-buffett',
    title: '동점 문제: 4분기 말 버크셔 해서웨이 13F 총액은 몇 억 달러?',
    hint: '3분기 말에는 3,040억 달러였어요. 점수가 같으면 더 가깝게 맞힌 사람이 위예요.',
    min: 2130,
    max: 3950,
    step: 10,
    base: 3040
  },
  opensAt: '2026-12-24T00:00:00.000Z',
  closesAt: '2027-02-05T23:59:59+09:00',
  status: 'open',
  answers: null,
  tiebreakAnswer: null
};
