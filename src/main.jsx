import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { captureAttributionInBrowser } from './lib/attribution.js'

// v12: 처음 들어온 주소의 utm·유입 도메인을 라우터가 주소를 바꾸기 전에 기록 (알림 신청 경로 집계용)
captureAttributionInBrowser()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
