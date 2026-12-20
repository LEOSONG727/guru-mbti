/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // 13F ARCADE 팔레트: 화면 코드에서 bg-arcade-ink 처럼 이름으로 쓴다 (값을 바꾸면 사이트 전체에 반영)
      colors: {
        arcade: {
          ink: '#18181B', // 테두리·제목·버튼 검정
          rose: '#E11D48', // 강조·매도·약세
          'rose-soft': '#FFF1F2',
          gold: '#FDE68A', // 노란 라벨·하이라이트
          cream: '#FBF8F1', // 카드 안쪽 배경
          paper: '#FBF3E4', // 따뜻한 종이 배경
          sky: '#0369A1', // 정보·콜옵션·X 발언
          'sky-soft': '#F0F9FF',
          green: '#059669', // 매수·강세
          'green-soft': '#ECFDF5',
        },
      },
      fontFamily: {
        sans: ["Pretendard", "-apple-system", "BlinkMacSystemFont", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
}
