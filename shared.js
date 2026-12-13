import { useEffect, useState, useSyncExternalStore } from 'react'
import { db } from './lib/db'
import { team } from './lib/team'
import { auth } from './lib/auth'
import { useLiveShared } from './lib/useLive'
import { social } from './lib/social'
import { push } from './lib/push'

export const MATROUH_CENTER = [31.3525, 27.2373]
export const PAGE = 'h-full overflow-y-auto pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-12'

export const USER_ROLES = [
  { name: 'customer', label: 'عميل' },
  { name: 'merchant', label: 'صاحب متجر' },
  { name: 'captain', label: 'كابتن توصيل' },
]
// دور المدير: بيدخل لوحة الإدارة برقم موبايل وكلمة سر (من غير جوجل)
export const MANAGER_ROLE = 'manager'
export const TEAM_ROLES = [
  { name: 'captain', label: 'كابتن', powers: ['read'] },
  { name: MANAGER_ROLE, label: 'مدير (لوحة الإدارة)', admin: true },
]

export const egp = (n) => `${Number(n || 0).toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 2 })} ج.م`
export const fmtDate = (d) => {
  try { return new Date(d).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) } catch { return '' }
}
export const km = (m) => (m < 1000 ? `${Math.round(m)} م` : `${(m / 1000).toFixed(1)} كم`)

// Customer-facing order steps
// الترتيب: جديد ← المتجر استلم وبيجهز ← الكابتن استلم وفي الطريق ← الكابتن وصل
// ← الكابتن سلّم (مستني تأكيد العميل) ← العميل أكد الاستلام (الطلب اتقفل)
export const CUSTOMER_STEPS = ['تم إرسال الطلب', 'جاري التجهيز', 'الطلب جاهز — انتظار الكابتن', 'الكابتن في الطريق', 'الكابتن وصل', 'تم الاستلام']
export function customerStep(status, prepReady = false) {
  if (status === 'new') return 0
  if (status === 'confirmed') return prepReady ? 2 : 1
  if (status === 'picked_up' || status === 'on_the_way') return 3
  if (status === 'arrived' || status === 'delivered') return 4
  if (status === 'completed') return 5
  return -1
}

// ===== مراحل التجهيز عند المتجر (قبل ما الكابتن يستلم) =====
// الطلب بيفضل «confirmed» والمرحلة في prep_stage — صاحب المتجر بيحرّكها بنفسه.
export const PREP_STAGES = [
  { key: 'received', label: 'تم استلام الطلب' },
  { key: 'preparing', label: 'جاري التجهيز' },
  { key: 'ready', label: 'الطلب جاهز — انتظار الكابتن' },
]
export const prepStageOf = (o) => (PREP_STAGES.some((s) => s.key === o?.prep_stage) ? o.prep_stage : 'received')
export const prepLabel = (o) => PREP_STAGES.find((s) => s.key === prepStageOf(o)).label
// كل أجزاء الطلب الشغالة جاهزة؟
export const partsReady = (parts) => {
  const live = (parts || []).filter((p) => p.status === 'confirmed')
  return live.length > 0 && live.every((p) => prepStageOf(p) === 'ready')
}
// حالة الطلب كله (ممكن يكون مجمع)
export function unitStatusLabel(u) {
  if (!u) return ''
  if (u.status === 'canceled') return orderStatusLabel(u.parts.find((p) => p.status === 'canceled'))
  if (u.status === 'confirmed') {
    const live = u.parts.filter((p) => p.status === 'confirmed')
    if (partsReady(u.parts)) return 'جاهز — انتظار الكابتن'
    return live.length === 1 ? prepLabel(live[0]) : 'جاري التجهيز'
  }
  return ORDER_LABEL[u.status] || u.status
}
// حالة التوصيلة عند الكابتن
export function jobLabel(j) {
  if (!j) return ''
  const ready = j.prep_stage === 'ready'
  if (j.status === 'ready') return ready ? 'الطلب جاهز للاستلام' : 'المتجر بيجهز الطلب'
  if (j.status === 'accepted') return ready ? 'الطلب جاهز — روح استلمه' : 'تم تعيين الكابتن · المتجر بيجهز'
  return JOB_LABEL[j.status] || j.status
}

// ===== الإلغاء =====
export const CUSTOMER_CANCEL_REASONS = ['غيرت رأيي', 'السعر غالي', 'هطلب بعدين', 'سبب تاني']
export const ADMIN_CANCEL_REASONS = ['المتجر قافل', 'المنتج مش موجود', 'الكابتن مش متاح', 'مشكلة في العنوان']
// العميل يقدر يلغي طول ما الطلب «تم استلام الطلب» أو «جاري تجهيزه»
export const CUSTOMER_CANCELABLE = ['new', 'confirmed']
export function orderStatusLabel(o) {
  if (!o) return ''
  if (o.status === 'canceled') return o.canceled_by_role === 'customer' ? 'ملغي من العميل' : 'ملغي من الإدارة'
  if (o.status === 'confirmed') return prepLabel(o)
  return ORDER_LABEL[o.status] || o.status
}

// ===== الطلب المجمع: سلة واحدة من كذا متجر = طلب واحد =====
// كل متجر ليه «جزء» (صف في orders) بيشوفه هو بس، والأجزاء مربوطة بـ bundle_id.
export const unitKey = (o) => o.bundle_id || o.id
// يجمع صفوف الطلبات لطلبات (كل طلب مجمع = عنصر واحد)
export function groupOrders(rows) {
  const map = new Map()
  for (const o of rows || []) {
    const k = unitKey(o)
    if (!map.has(k)) map.set(k, { id: k, parts: [], bundle: !!o.bundle_id })
    map.get(k).parts.push(o)
  }
  return [...map.values()].map((u) => {
    u.parts.sort((a, b) => (Number(a.bundle_part) || 0) - (Number(b.bundle_part) || 0))
    const first = u.parts[0]
    return {
      ...u,
      order_no: first.bundle_no || first.order_no,
      createdAt: first.createdAt,
      total: u.parts.filter((p) => !['rejected', 'canceled'].includes(p.status)).reduce((s, p) => s + (Number(p.total) || 0), 0),
      status: unitStatus(u.parts),
      first,
    }
  })
}
// ===== البحث في الطلبات: برقم الطلب أو اسم المتجر أو الكابتن أو العميل =====
// بيوحّد الأرقام العربية والإنجليزي وهمزات الألف والتاء المربوطة،
// فـ«أحمد» و«احمد» و«٠١٢» و«012» كلهم بيلاقوا نفس الطلب.
export function normSearch(v) {
  return String(v || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}
// كل نص الطلب اللي البحث بيدور فيه
export function orderSearchText(o) {
  if (!o) return ''
  const items = Array.isArray(o.items) ? o.items.map((i) => i?.name).filter(Boolean) : []
  return normSearch([
    o.order_no, o.bundle_no,
    o.store_name, o.customer_name, o.customer_phone,
    o.captain_name, o.captain_phone,
    o.address, o.district_name, o.zone_name, o.notes,
    ...items,
  ].filter(Boolean).join(' '))
}
const wordsOf = (q) => normSearch(q).split(' ').filter(Boolean)
// طلب واحد (صف واحد)
export function orderMatches(o, q) {
  const words = wordsOf(q)
  if (!words.length) return true
  const hay = orderSearchText(o)
  return words.every((w) => hay.includes(w))
}
// طلب كامل (ممكن يكون مجمع من كذا متجر) — بيدور في كل أجزائه
export function unitMatches(u, q) {
  const words = wordsOf(q)
  if (!words.length) return true
  const parts = u?.parts || u?.jobs || (u ? [u] : [])
  const hay = parts.map(orderSearchText).join(' ') + ' ' + normSearch(u?.order_no)
  return words.every((w) => hay.includes(w))
}

const RANK = { new: 0, confirmed: 1, picked_up: 2, on_the_way: 2, arrived: 3, delivered: 4, completed: 5 }
// الحالة العامة للطلب المجمع = أبطأ متجر شغال فيه
export function unitStatus(parts) {
  const live = parts.filter((p) => !['rejected', 'canceled'].includes(p.status))
  if (!live.length) {
    const c = parts.find((p) => p.status === 'canceled')
    return c ? 'canceled' : 'rejected'
  }
  return live.reduce((m, p) => ((RANK[p.status] ?? 0) < (RANK[m] ?? 0) ? p.status : m), live[0].status)
}
export const ORDER_LABEL = {
  new: 'جديد',
  confirmed: 'جاري التجهيز',
  picked_up: 'الكابتن في الطريق',
  on_the_way: 'الكابتن في الطريق',
  arrived: 'الكابتن وصل',
  delivered: 'مستني تأكيد الاستلام',
  completed: 'تم الاستلام',
  rejected: 'مرفوض من المتجر',
  canceled: 'ملغي',
}
export const JOB_LABEL = {
  ready: 'المتجر بيجهز الطلب',
  accepted: 'تم تعيين الكابتن',
  picked_up: 'استلمت الطلب · في الطريق',
  on_the_way: 'في الطريق',
  arrived: 'وصلت عند العميل',
  delivered: 'تم التوصيل',
  canceled: 'الطلب اتلغى',
}

// ── نظام القسم: سلة عادية · صيدلية (طلب دواء بروشتة) · حجز موعد ──
export function categoryMode(cat) {
  if (!cat) return 'shop'
  if (cat.mode === 'pharmacy' || cat.mode === 'booking' || cat.mode === 'shop') return cat.mode
  const slug = String(cat.slug || '')
  if (slug === 'pharmacy') return 'pharmacy'
  if (['clinics', 'services', 'tourism'].includes(slug)) return 'booking'
  return 'shop'
}
export const modeOfStore = (store, cats) => categoryMode((cats || []).find((c) => c.id === store?.category_id))

export const BOOKING_LABEL = {
  new: 'جديد — مستني مكالمة',
  confirmed_phone: 'تم التأكيد تليفونيا',
  booked: 'تم الحجز',
  rejected: 'تم الرفض',
}
export const BOOKING_ACTIONS = [
  { to: 'confirmed_phone', label: 'تم التأكيد تليفونيا' },
  { to: 'booked', label: 'تم الحجز' },
  { to: 'rejected', label: 'تم الرفض' },
]

// ── المتاجر الخاصة: اشتراك شهري أو فترة تجريبية (من لوحة الإدارة) ──
const endOfDay = (d) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x }
export function trialEndDate(store) {
  if (!store?.sub_start || !Number(store?.trial_days)) return null
  const d = new Date(store.sub_start)
  if (isNaN(d)) return null
  d.setDate(d.getDate() + Number(store.trial_days))
  return d
}
export function subEndDate(store) {
  if (store?.sub_end) { const d = new Date(store.sub_end); if (!isNaN(d)) return d }
  return trialEndDate(store)
}
// متجر عادي = ظاهر دايمًا. متجر خاص = ظاهر طول ما الاشتراك أو التجربة شغالة
// وبعد ما يخلص بيختفي لوحده من عند العملاء.
export function isStoreActive(store) {
  if (!store) return false
  if (!store.is_private) return true
  const e = subEndDate(store)
  if (!e) return false
  return endOfDay(e).getTime() >= Date.now()
}
// عدد الأيام المتتبقية بالتقويم: 0 = بينتهي النهاردة · 1 = بينتهي بكره
export function subDaysLeft(store) {
  const e = subEndDate(store)
  if (!e) return null
  const a = new Date(); a.setHours(0, 0, 0, 0)
  const b = new Date(e); b.setHours(0, 0, 0, 0)
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}
export const dateOnly = (d) => {
  if (!d) return ''
  try { return new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) } catch { return '' }
}
export function addMonths(date, months = 1) {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d.toISOString().slice(0, 10)
}

// ── App settings (admin-controlled switches, stored in `settings` / id 'main') ──
export function useAppSettings() {
  const { data } = useLiveShared('settings', {})
  const rows = data || []
  const row = rows.find((r) => r.id === 'main') || rows[0] || null
  return { otp_required: !!row?.otp_required }
}

// Phone numbers are typed in Arabic-Indic digits too; store Latin digits only.
export function normalizePhone(v) {
  const latin = String(v || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
  return latin.replace(/[^\d]/g, '')
}

// ===== رقم موبايل مصري: 010 / 011 / 012 / 015 ومكون من 11 رقم =====
export const EG_PHONE = /^01[0125]\d{8}$/
/** بيرجع نص المشكلة أو '' لو الرقم سليم */
export function phoneError(v) {
  const p = normalizePhone(v)
  if (!p) return 'اكتب رقم الموبايل'
  if (!/^01\d{9}$/.test(p)) return 'اكتب رقم مصري صحيح من 11 رقم'
  if (!EG_PHONE.test(p)) return 'الرقم لازم يبدأ بـ 010 أو 011 أو 012 أو 015'
  return ''
}

// ===== وسايل التوصيل بتاعة كابتن المتجر =====
export const VEHICLES = [
  { id: 'motorcycle', label: 'موتوسيكل' },
  { id: 'car', label: 'عربية' },
  { id: 'bicycle', label: 'عجلة' },
]
export const vehicleLabel = (v) => VEHICLES.find((x) => x.id === v)?.label || '—'

// ===== كباتن المتجر الخاصين: كل متجر ليه مجموعة كباتن يديرها صاحبه =====
// صاحب المتجر بيعمل المجموعة (هو مالكها)، والكابتن بيدخلها لما صاحب المتجر يوافق.
export async function crewGroupFor(store) {
  const g = await social.getOrCreateGroup({ name: `كباتن ${store.name || 'المتجر'}`, key: 'crew-' + store.id, closed: true })
  return g.id
}
export function captainLinkFor(storeId, crewGid) {
  const base = (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/+$/, '')
  return `${base}/captain?store=${encodeURIComponent(storeId)}&crew=${encodeURIComponent(crewGid)}`
}
// لينك المتجر اللي الكابتن فتحه — بنحفظه عشان يفضل بعد التسجيل والدخول
const CREW_LINK_KEY = 'qareeb_crew_link'
export function readCrewLink() {
  try {
    const q = new URLSearchParams(window.location.search)
    const hq = new URLSearchParams((window.location.hash.split('?')[1]) || '')
    const store = q.get('store') || hq.get('store')
    const crew = q.get('crew') || hq.get('crew')
    if (store && crew) {
      const v = { store, crew }
      localStorage.setItem(CREW_LINK_KEY, JSON.stringify(v))
      return v
    }
    const saved = JSON.parse(localStorage.getItem(CREW_LINK_KEY) || 'null')
    return saved?.store && saved?.crew ? saved : null
  } catch { return null }
}
export function clearCrewLink() { try { localStorage.removeItem(CREW_LINK_KEY) } catch {} }

// ===== أي مفتاح من صف الإعدادات =====
export function useSetting(key, fallback = false) {
  const { data } = useLiveShared('settings', {})
  const row = (data || []).find((r) => r.id === 'main')
  if (!row) return fallback
  const v = row[key]
  return v === undefined || v === null ? fallback : v
}

// الموافقة التلقائية على انضمام العميل — شغالة افتراضيًا
export const useCustomerAutoApprove = () => useSetting('customer_auto_approve', true) !== false
// تسجيل الدخول بحساب جوجل للعميل فقط — مقفول افتراضيًا
export const useGoogleCustomerLogin = () => useSetting('google_customer_login', false) === true

// إعدادات البانرات المنبثقة
export const useBannerSettings = () => {
  const { data } = useLiveShared('settings', {})
  const row = (data || []).find((r) => r.id === 'main') || {}
  const delay = Number(row.banner_delay)
  return {
    mode: row.banner_mode === 'static' ? 'static' : 'popup',
    position: ['top', 'bottom', 'center'].includes(row.banner_position) ? row.banner_position : 'center',
    delay: [3, 5, 10].includes(delay) ? delay : 3,
  }
}

export function errText(e, fallback = 'حصلت مشكلة، حاول تاني') {
  if (!e) return fallback
  if (e.say) return e.say
  const c = e.code
  if (c === 'RULE_DENIED' || c === 'FORBIDDEN' || e.status === 403) return 'مش مسموح لحسابك بالعملية دي'
  if (c === 'EXPECT_FAILED') return 'الطلب اتغير من شوية، حدّث الصفحة'
  if (c === 'NETWORK' || c === 'TIMEOUT') return 'النت ضعيف، حاول تاني'
  return fallback
}

// ── Group ids (published by the admin on first open) ──
let gidPromise = null
export function getGids() {
  if (!gidPromise) {
    gidPromise = (async () => {
      try {
        const row = await db.getShared('app_config', 'main')
        if (row?.users_gid && row?.team_gid) return { users: row.users_gid, team: row.team_gid }
      } catch {}
      const [t, u] = await Promise.all([team.groupId(), team.usersGroupId()])
      return { users: u, team: t }
    })().catch((e) => { gidPromise = null; throw e })
  }
  return gidPromise
}

// ── Signed-in person ──
export function useMe() {
  const [me, setMe] = useState({ loading: true, user: null, member: null })
  useEffect(() => auth.onAuthChange(async (u) => {
    if (!u) return setMe({ loading: false, user: null, member: null })
    setMe((m) => ({ ...m, loading: true, user: u }))
    try {
      const member = await team.currentMember()
      setMe({ loading: false, user: u, member })
    } catch {
      setMe({ loading: false, user: u, member: null })
    }
  }), [])
  return me
}

// ── Location ──
export function requestLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ ok: false, code: 'unsupported' })
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ ok: true, lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => resolve({ ok: false, code: e.code === 1 ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    )
  })
}
// Only uses the location when the person already allowed it — never prompts.
export async function silentLocation() {
  try {
    const s = await navigator.permissions?.query({ name: 'geolocation' })
    if (s?.state !== 'granted') return null
    const r = await requestLocation()
    return r.ok ? r : null
  } catch { return null }
}

// ── Selected governorate (per device) ──
const GOV_KEY = 'qareeb_gov'
export function useGovernorate(govs) {
  const [id, setId] = useState(() => localStorage.getItem(GOV_KEY) || '')
  const active = govs.filter((g) => g.is_active)
  const valid = active.find((g) => g.id === id)
  const current = valid || active[0] || null
  const choose = (gid) => { localStorage.setItem(GOV_KEY, gid); setId(gid) }
  return [current, choose]
}

// ── Cart (device-local). Each item remembers its store, so one cart can hold
// several stores when the admin turns that on (settings.multi_store_cart). ──
const CART_KEY = 'qareeb_cart_v1'
const EMPTY = { items: [] }
function normalizeCart(raw) {
  if (!raw || !Array.isArray(raw.items)) return EMPTY
  const legacy = raw.store // older carts: one store for all items
  const items = raw.items
    .map((i) => ({ ...i, storeId: i.storeId || legacy?.id || '', storeName: i.storeName || legacy?.name || '' }))
    .filter((i) => i.storeId)
  return items.length ? { items } : EMPTY
}
let cart = (() => { try { return normalizeCart(JSON.parse(localStorage.getItem(CART_KEY))) } catch { return EMPTY } })()
const listeners = new Set()
function setCart(next) {
  cart = next
  try { localStorage.setItem(CART_KEY, JSON.stringify(next)) } catch {}
  listeners.forEach((l) => l())
}
export const cartStore = {
  subscribe(l) { listeners.add(l); return () => listeners.delete(l) },
  get: () => cart,
  qty(pid) { return cart.items.find((i) => i.id === pid)?.qty || 0 },
  isOtherStore(storeId) { return cart.items.some((i) => i.storeId !== storeId) },
  otherStoreNames(storeId) { return [...new Set(cart.items.filter((i) => i.storeId !== storeId).map((i) => i.storeName))] },
  add(store, p) {
    const ex = cart.items.find((i) => i.id === p.id)
    const items = ex
      ? cart.items.map((i) => (i.id === p.id ? { ...i, qty: i.qty + 1 } : i))
      : [...cart.items, { id: p.id, name: p.name, price: Number(p.price) || 0, image: p.image || '', qty: 1, storeId: store.id, storeName: store.name }]
    setCart({ items })
  },
  setQty(pid, q) {
    const items = q <= 0 ? cart.items.filter((i) => i.id !== pid) : cart.items.map((i) => (i.id === pid ? { ...i, qty: q } : i))
    setCart(items.length ? { items } : EMPTY)
  },
  removeStore(storeId) {
    const items = cart.items.filter((i) => i.storeId !== storeId)
    setCart(items.length ? { items } : EMPTY)
  },
  clear() { setCart(EMPTY) },
}
export function useCart() { return useSyncExternalStore(cartStore.subscribe, cartStore.get) }
export const cartTotal = (c) => c.items.reduce((s, i) => s + i.price * i.qty, 0)
export const cartCount = (c) => c.items.reduce((s, i) => s + i.qty, 0)
// السلة مقسومة حسب المتجر: [{ id, name, items }]
export function cartGroups(c) {
  const map = new Map()
  for (const i of c.items) {
    if (!map.has(i.storeId)) map.set(i.storeId, { id: i.storeId, name: i.storeName, items: [] })
    map.get(i.storeId).items.push(i)
  }
  return [...map.values()]
}

// ===== سلة من كذا متجر — الإدارة بتشغّلها وتقفلها =====
export function useMultiStoreCart() {
  const { data } = useLiveShared('settings', {})
  const row = (data || []).find((r) => r.id === 'main')
  return !!row?.multi_store_cart
}

// ===== قبول الطلب وإرساله للكباتن (التاجر أو الإدارة) =====
// dispatch: { mode: 'open' } لكل الكباتن المتاحين، أو { mode: 'targeted', phones: [...] }
// لكابتن/كباتن المتجر بالذات، أو { mode: 'crew', gid, uids, single } لكباتن المتجر الخاصين.
export async function acceptOrder(o, byUid, dispatch = { mode: 'open' }) {
  const gids = await getGids()
  // الطلب المجمع بيروح لكباتن التطبيق بس (مش كباتن المتجر الخاصين)
  if (o.bundle_id) dispatch = { mode: 'open' }
  const crew = dispatch.mode === 'crew' && dispatch.gid && (dispatch.uids || []).length ? dispatch : null
  const targetPhones = dispatch.mode === 'targeted' ? (dispatch.phones || []).filter(Boolean) : []
  const fields = ['status', 'captain_id', 'captain_phone']
  const place = crew
    ? { groupId: crew.gid, visibleTo: crew.single ? 'user:' + crew.uids[0] : 'role:captain', writableBy: 'role:captain', writableFields: fields }
    : { groupId: gids.team, visibleTo: 'creator-and-admin', writableBy: 'role:captain', writableFields: fields }
  await db.batch([
    { action: 'updateShared', collection: 'orders', id: o.id, data: { status: 'confirmed' }, expect: { status: 'new' } },
    {
      action: 'insertShared', collection: 'jobs', id: o.id,
      data: {
        order_id: o.id, order_no: o.order_no, status: 'ready', captain_id: null, merchant_id: byUid,
        dispatch: crew ? 'crew' : targetPhones.length ? 'targeted' : 'open', target_phones: targetPhones,
        store_id: o.store_id || '',
        ...(o.bundle_id ? { bundle_id: o.bundle_id, bundle_no: o.bundle_no || o.order_no, bundle_size: Number(o.bundle_size) || 1, bundle_part: Number(o.bundle_part) || 0 } : {}),
        store_name: o.store_name, store_phone: o.store_phone, store_address: o.store_address, store_lat: o.store_lat, store_lng: o.store_lng,
        customer_id: o.customer_id || '', store_owner_id: o.merchant_hidden ? '' : (o.merchant_id || ''),
        customer_name: o.customer_name, customer_phone: o.customer_phone, address: o.address, district_name: o.district_name, zone_name: o.zone_name,
        notes: o.notes, lat: o.lat, lng: o.lng, items: o.items, subtotal: o.subtotal, delivery_fee: o.delivery_fee, total: o.total,
      },
      ...place,
    },
  ])
  // كباتن المتجر الخاصين: إشعار على الموبايل لكل كابتن اتبعتله الطلب
  if (crew) {
    const body = `طلب #${o.order_no || ''} · ${o.store_name || ''} · الحالة: جاري التجهيز`
    await Promise.allSettled(crew.uids.map((u) => push.send(u, { title: 'عندك طلب توصيل جديد من المتجر', body, url: '#/captain', sound: 'bell' })))
  }
}

// ===== هوية التطبيق (الاسم واللوجو والاستايل) — من الإدارة =====
export const DEFAULT_BRAND = { name: 'قريب', name_en: 'QAREEB', tagline: 'كل اللي محتاجه.. قريب منك', logo: '', color: '#0F5132', font: 'Cairo' }
export const BRAND_FONTS = [
  { id: 'Cairo', label: 'Cairo' },
  { id: 'Tajawal', label: 'Tajawal' },
  { id: 'Almarai', label: 'Almarai' },
  { id: 'IBM Plex Sans Arabic', label: 'IBM Plex Arabic' },
]
let brandState = { ...DEFAULT_BRAND }
const brandSubs = new Set()
export function setBrand(row) {
  const next = {
    name: (row?.brand_name || '').trim() || DEFAULT_BRAND.name,
    name_en: (row?.brand_name_en ?? DEFAULT_BRAND.name_en),
    tagline: (row?.brand_tagline ?? DEFAULT_BRAND.tagline),
    logo: row?.brand_logo || '',
    color: /^#[0-9a-f]{6}$/i.test(row?.brand_color || '') ? row.brand_color : DEFAULT_BRAND.color,
    font: BRAND_FONTS.some((f) => f.id === row?.brand_font) ? row.brand_font : DEFAULT_BRAND.font,
  }
  if (JSON.stringify(next) === JSON.stringify(brandState)) return
  brandState = next
  brandSubs.forEach((f) => f())
}
export const brandName = () => brandState.name
export function useBrand() {
  return useSyncExternalStore((cb) => { brandSubs.add(cb); return () => brandSubs.delete(cb) }, () => brandState)
}
export function hexToRgbTriplet(hex) {
  const h = hex.replace('#', '')
  return `${parseInt(h.slice(0, 2), 16)} ${parseInt(h.slice(2, 4), 16)} ${parseInt(h.slice(4, 6), 16)}`
}
export function pageTitle(name, pathname = '') {
  const p = pathname || (window.location.hash || '').replace(/^#/, '')
  const suffix = p.startsWith('/merchant') ? ' - التاجر'
    : p.startsWith('/captain') ? ' - الكابتن'
    : p.startsWith('/admin') ? ' - الإدارة'
    : ''
  return `${name}${suffix}`
}
export function applyBrandToPage(b, pathname = '') {
  const root = document.documentElement
  root.style.setProperty('--color-primary', hexToRgbTriplet(b.color))
  root.style.setProperty('--font-main', `'${b.font}'`)
  document.title = pageTitle(b.name, pathname)
}

// ===== منع ظهور الطلبات للتاجر =====
export function useOrdersBlockAll() {
  const { data } = useLiveShared('settings', {})
  const row = (data || []).find((r) => r.id === 'main')
  return !!row?.orders_blocked_all
}

// ===== ربط صفحة «حذف الحساب» في صفحة حسابي — الإدارة بتشغّلها وتقفلها =====
// المفتاح بيتحكم في ظهور السطر في «حسابي» بس. اللينك المباشر /delete-account
// بيفضل شغال دايمًا لأنه اللينك المطلوب في Google Play.
export function useDeleteAccountLink() {
  const { data } = useLiveShared('settings', {})
  const row = (data || []).find((r) => r.id === 'main')
  if (!row) return false
  return row.delete_account_link !== false
}

// ===== رسوم التوصيل =====
// 'free' مجاني · 'fixed' مبلغ ثابت · 'distance' حسب المسافة · 'zone' حسب منطقة العنوان
// المتجر بيحدد النوع، والإدارة تقدر تغيّره لأي متجر من لوحتها.
export function deliveryType(store) {
  const t = store?.delivery_type
  return t === 'free' || t === 'fixed' || t === 'distance' ? t : 'zone'
}
// لو الرسوم ثابتة أو مجانية بيرجع المبلغ، ولو حسب المنطقة أو المسافة بيرجع null
export function fixedDeliveryFee(store) {
  const t = deliveryType(store)
  if (t === 'free') return 0
  if (t === 'fixed') return Number(store?.delivery_fee) || 0
  return null
}
export const feeBase = (store) => Number(store?.fee_base) || 0
export const feePerKm = (store) => Number(store?.fee_per_km) || 0
// رسوم المسافة: مبلغ البداية + سعر الكيلو × المسافة
// لو المسافة مش معروفة (مفيش موقع) بترجع مبلغ البداية عشان الطلب ميبقاش ببلاش.
export function distanceFee(store, kmValue) {
  const base = feeBase(store)
  const per = feePerKm(store)
  if (kmValue == null || !Number.isFinite(kmValue)) return Math.max(0, Math.round(base))
  return Math.max(0, Math.round(base + per * Math.max(0, kmValue)))
}
// رسوم المنطقة: بتدور على اسم منطقة من العنوان، ولو ملقتهاش بتاخد أعلى رسوم محافظة المتجر
export function zoneFeeFor(store, zones, addressText) {
  const govId = store?.governorate_id
  const rows = (zones || []).filter((z) => z.is_active && (!govId || z.governorate_id === govId))
  const text = String(addressText || '').trim()
  if (text) {
    const hit = rows
      .filter((z) => (z.name || '').trim() && text.includes(String(z.name).trim()))
      .sort((a, b) => String(b.name).length - String(a.name).length)[0]
    if (hit) return Number(hit.delivery_fee) || 0
  }
  return zoneFeeRange(store, zones)?.max ?? 0
}
// السعر النهائي للتوصيل: opts = { km, zones, addressText }
export function deliveryFeeFor(store, opts = {}) {
  const t = deliveryType(store)
  if (t === 'free') return 0
  if (t === 'fixed') return Number(store?.delivery_fee) || 0
  if (t === 'distance') return distanceFee(store, opts.km)
  return zoneFeeFor(store, opts.zones, opts.addressText)
}
// أقل وأكتر رسوم في مناطق المحافظة بتاعة المتجر (لما الرسوم حسب المنطقة)
export function zoneFeeRange(store, zones) {
  const govId = store?.governorate_id
  const fees = (zones || [])
    .filter((z) => z.is_active && (!govId || z.governorate_id === govId))
    .map((z) => Number(z.delivery_fee) || 0)
  if (!fees.length) return null
  const min = Math.min(...fees)
  const max = Math.max(...fees)
  return { min, max }
}
// نص مختصر يوضح رسوم التوصيل قبل الطلب
export function deliveryLabel(store, zones) {
  const t = deliveryType(store)
  if (t === 'free') return 'مجانًا'
  if (t === 'fixed') return egp(Number(store?.delivery_fee) || 0)
  if (t === 'distance') {
    const base = feeBase(store)
    const per = feePerKm(store)
    if (per > 0) return base > 0 ? `من ${egp(base)} + ${egp(per)}/كم` : `${egp(per)}/كم`
    return base > 0 ? `من ${egp(base)}` : 'حسب المسافة'
  }
  const r = zoneFeeRange(store, zones)
  if (!r) return 'بيتحدد حسب المنطقة'
  return r.min === r.max ? egp(r.min) : `من ${egp(r.min)} لـ ${egp(r.max)}`
}

// ===== أقسام المتجر الداخلية (مشويات، مشروبات، ...) =====
// بتتخزن على المتجر نفسه: sections = [{ id, name }] بالترتيب، والمنتج عليه section_id
export const OTHER_SECTION = '__other'
export function storeSections(store) {
  const list = Array.isArray(store?.sections) ? store.sections : []
  return list.filter((s) => s && s.id && String(s.name || '').trim())
}
export function newSectionId() {
  return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}
// بيرجّع [{ id, name, items }] بترتيب أقسام المتجر، والمنتجات اللي ملهاش قسم (أو قسمها اتمسح) في «أخرى» آخر حاجة
export function groupBySections(products, sections) {
  const known = new Set(sections.map((s) => s.id))
  const groups = sections.map((s) => ({ id: s.id, name: s.name, items: products.filter((p) => p.section_id === s.id) }))
  const rest = products.filter((p) => !p.section_id || !known.has(p.section_id))
  if (rest.length) groups.push({ id: OTHER_SECTION, name: sections.length ? 'أخرى' : 'كل المنتجات', items: rest })
  return groups.filter((g) => g.items.length > 0)
}

// ===== كلمة زرار الإجراء: إضافة للسلة ولا حجز؟ =====
// كلمات «الإضافة» بتضيف الصنف للسلة، وأي كلمة تانية (حجز / حجز موعد / احجز / اطلب ميعاد…)
// بتفتح صفحة الحجز بدل السلة. خانة فاضية معناها الإضافة العادية (زرار +).
export const ADD_WORDS = ['اضافه', 'اضف', 'اضافه للسله', 'اضف للسله', 'اضف للطلب', 'اطلب', 'اطلب الان', 'اطلب دلوقتي', 'اشتري', 'اشتري الان', 'اطلبه']
export const actionLabel = (v) => String(v == null ? '' : v).trim().slice(0, 20)
export function isAddAction(label) {
  const w = actionLabel(label)
  if (!w) return true
  return ADD_WORDS.includes(normSearch(w))
}
// الصنف ده محتاج صفحة حجز؟
export const needsBooking = (p) => !isAddAction(p?.action_label)
// لينك صفحة الحجز بتاعة المكان، ومعه اسم الصنف عشان يظهر جوه الصفحة ويتسجل في الحجز
export function bookingPath(store, product) {
  const base = `/book/${store?.category_id || ''}/${store?.id || ''}`
  const item = String(product?.name || '').trim()
  return item ? `${base}?item=${encodeURIComponent(item)}` : base
}
