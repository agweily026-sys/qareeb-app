import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// مزامنة لون الشريط العلوي للمتصفح
;(() => {
  const sync = () => {
    try {
      const style = getComputedStyle(document.documentElement)
      let raw = style.getPropertyValue('--color-bg').trim() || style.getPropertyValue('--color-primary').trim()
      if (raw) {
        const rgb = raw.split(/\s+/).map(Number)
        if (rgb.length === 3 && rgb.every((n) => !isNaN(n))) {
          const hex = '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')
          const meta = document.querySelector('meta[name="theme-color"]')
          if (meta) meta.setAttribute('content', hex)
        }
      }
    } catch {}
  }
  requestAnimationFrame(sync)
})()

// إخفاء شاشة التحميل المبدئية إن وجدت
const splash = document.getElementById('app-splash')
if (splash) {
  requestAnimationFrame(() => {
    splash.classList.add('hide')
    setTimeout(() => splash.remove(), 400)
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)