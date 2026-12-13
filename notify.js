import { useSyncExternalStore } from 'react'
import { db } from './lib/db'
import { push } from './lib/push'
import { getGids } from './shared'

export const NOTE = {
  newOrderAdmin: 'طلب جديد',
  newOrderMerchant: 'عندك طلب جديد - جهزه',
  preparingCustomer: 'طلبك جاري تجهيزه',
  preparingStaff: 'المتجر استلم الطلب وبيجهزه',
  readyCustomer: 'طلبك جاهز وبينتظر الكابتن',
  readyCaptain: 'الطلب جاهز في المتجر — روح استلمه',
  readyStaff: 'المتجر جهّز الطلب وبينتظر الكابتن',
  pickedUp: 'الكابتن استلم الطلب وفي الطريق ليك',
  arrived: 'الكابتن وصل عندك',
  confirmAsk: 'أكد استلام طلبك',
}

export const noteBody = (o, status) => `طلب #${o.order_no || ''} · ${o.store_name || ''} · الحالة: ${status}`

const URL_OF = {
  customer: (o) => `#/orders/${o.order_id || o.id}`,
  merchant: () => '#/merchant',
  admin: () => '#/admin',
  captain: () => '#/captain',
}

function showLocalNotification(title, body, url = '') {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission !== 'granted') return
    const n = new Notification(title || 'تنبيه جديد', {
      body: body || '',
      dir: 'rtl',
      lang: 'ar',
    })
    n.onclick = () => {
      try {
        window.focus()
        if (url) window.location.hash = url.replace(/^#/, '')
        n.close()
      } catch {}
    }
  } catch {}
}

export async function sendNotes(order, fromId, notes) {
  try {
    const list = Array.isArray(notes) ? notes : []
    if (!list.length) return

    playAlert(false)

    const gids = await getGids().catch(() => ({ users: null }))
    const orderId = order?.order_id || order?.id || ''

    await Promise.allSettled(
      list.map(async (n) => {
        if (n.role !== 'admin' && !n.userId) return
        const body = noteBody(order || {}, n.status)
        const url = URL_OF[n.role] ? URL_OF[n.role](order || {}) : '#/admin'

        showLocalNotification(n.title, body, url)

        const row = {
          to_role: n.role,
          to_user: n.role === 'admin' ? '' : n.userId,
          from_id: fromId,
          title: n.title,
          body,
          order_id: orderId,
          order_no: order?.order_no || '',
          store_name: order?.store_name || '',
          status_label: n.status,
          url: url.replace(/^#/, ''),
          kind: n.kind || '',
        }
        const id = `${orderId}:${n.kind || n.title}:${n.role}`
        await db
          .insertShared('notifications', row, id, {
            groupId: gids?.users || null,
            visibleTo: n.role === 'admin' ? 'creator-and-admin' : 'user:' + n.userId,
          })
          .catch(() => {})

        if (n.role !== 'admin') {
          await push.send(n.userId, { title: n.title, body, url, sound: 'bell' }).catch(() => {})
        }
      })
    )
  } catch {}
}

const SOUND_KEY = 'qareeb_notif_sound'
let soundOn = (() => {
  try {
    return localStorage.getItem(SOUND_KEY) !== '0'
  } catch {
    return true
  }
})()
const soundSubs = new Set()
export function setSoundOn(v) {
  soundOn = !!v
  try {
    localStorage.setItem(SOUND_KEY, v ? '1' : '0')
  } catch {}
  soundSubs.forEach((f) => f())
}
export function useSoundOn() {
  return useSyncExternalStore(
    (cb) => {
      soundSubs.add(cb)
      return () => soundSubs.delete(cb)
    },
    () => soundOn
  )
}

let ctx = null
function audioCtx() {
  try {
    if (typeof window === 'undefined') return null
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return null
    if (!ctx) ctx = new AudioContextClass()
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    return ctx
  } catch {
    return null
  }
}

export function requestNotificationPermission() {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {})
    }
  } catch {}
}

if (typeof window !== 'undefined' && !window.__qareebNotifyUnlockBound) {
  window.__qareebNotifyUnlockBound = true
  const unlock = () => {
    audioCtx()
    requestNotificationPermission()
  }
  window.addEventListener('pointerdown', unlock, { passive: true })
  window.addEventListener('keydown', unlock, { passive: true })
}

export function playAlert(force = false) {
  if (!soundOn && !force) return
  const c = audioCtx()
  if (!c) return
  try {
    const t = c.currentTime
    const tones = [
      [880, 0],
      [1175, 0.18],
      [1568, 0.36],
    ]
    for (const [f, d] of tones) {
      const o = c.createOscillator()
      const g = c.createGain()
      o.type = 'sine'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + d)
      g.gain.exponentialRampToValueAtTime(0.35, t + d + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.32)
      o.connect(g).connect(c.destination)
      o.start(t + d)
      o.stop(t + d + 0.35)
    }
    try {
      navigator.vibrate?.([120, 60, 120])
    } catch {}
  } catch {}
}

const seenSubs = new Set()
export function getSeen(key) {
  try {
    return Number(localStorage.getItem('qareeb_seen_' + key)) || 0
  } catch {
    return 0
  }
}
export function markSeen(key) {
  try {
    localStorage.setItem('qareeb_seen_' + key, String(Date.now()))
  } catch {}
  seenSubs.forEach((f) => f())
}
export function useSeen(key) {
  return useSyncExternalStore(
    (cb) => {
      seenSubs.add(cb)
      return () => seenSubs.delete(cb)
    },
    () => getSeen(key)
  )
}

export function isRated(key) {
  try {
    return localStorage.getItem('qareeb_rated_' + key) === '1'
  } catch {
    return false
  }
}
export function setRated(key) {
  try {
    localStorage.setItem('qareeb_rated_' + key, '1')
  } catch {}
}