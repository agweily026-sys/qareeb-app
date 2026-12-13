import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UserCheck, ReceiptText, Store, Users, Map, MapPinned, Building2, LayoutGrid, Image as ImageIcon, MousePointerClick, LogOut, ShieldAlert, ShieldCheck, Settings2, CalendarClock, AlertTriangle, Phone, Bell, Bike } from 'lucide-react'
import { useNotificationHub, useMyNotes, BellButton } from '../../components/Notifications'
import TeamLogin from '../../components/TeamLogin'
import { db } from '../../lib/db'
import { team } from '../../lib/team'
import { auth } from '../../lib/auth'
import { triggers } from '../../lib/triggers'
import { useLiveShared } from '../../lib/useLive'
import { Brand, Btn, Img, PageLoader } from '../../components/ui'
import { useMe, egp, fmtDate, TEAM_ROLES, MANAGER_ROLE, categoryMode, useBrand } from '../../shared'
import { categoryPhotoFallbacks } from '../../categoryArt'
import AdminCrud from './AdminCrud'
import AdminStores from './AdminStores'
import AdminOrders from './AdminOrders'
import AdminBookings from './AdminBookings'
import { AdminApprovals, AdminPeople, grantManagerPowers } from './AdminPeople'
import AdminSettings from './AdminSettings'
import AdminCaptains from './AdminCaptains'
import AdminBanners from './AdminBanners'

const OWNER_UID = (import.meta.env.VITE_APP_OWNER_ID || '3ee01d93-9092-4b42-b15e-1f44dc88b2ae').trim().toLowerCase()
const OWNER_EMAIL = 'agweily026@gmail.com'
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || 'https://fazmxtgjddyxjomqtkue.supabase.co').trim()
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()

function isOwnerAccount(user) {
  if (!user) return false
  const uid = String(user.id || '').trim().toLowerCase()
  const email = String(user.email || '').trim().toLowerCase()
  return (OWNER_UID && uid === OWNER_UID) || email === OWNER_EMAIL
}

function readStoredSupabaseUser() {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith('sb-') || !key.endsWith('-auth-token')) continue
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw)
      const user = parsed?.user || parsed?.currentSession?.user || null
      if (isOwnerAccount(user)) return user
    }
  } catch {}

  try {
    const hash = window.location.hash || ''
    const tokenMatch = hash.match(/access_token=([^&]+)/)
    if (tokenMatch?.[1]) {
      const payloadPart = tokenMatch[1].split('.')[1]
      if (payloadPart) {
        const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/')
        const decoded = JSON.parse(atob(normalized))
        const syntheticUser = {
          id: decoded?.sub || '',
          email: decoded?.email || '',
        }
        if (isOwnerAccount(syntheticUser)) return syntheticUser
      }
    }
  } catch {}

  return null
}

async function fetchLiveSupabaseUser() {
  const cached = readStoredSupabaseUser()
  if (cached) return cached

  try {
    const mod = await import('../../lib/supabase').catch(() => null)
    const client = mod?.supabase
    if (client?.auth?.getSession) {
      const { data } = await client.auth.getSession()
      if (isOwnerAccount(data?.session?.user)) return data.session.user
    }
  } catch {}

  try {
    const hash = window.location.hash || ''
    const tokenMatch = hash.match(/access_token=([^&]+)/)
    if (tokenMatch?.[1] && SUPABASE_URL) {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${decodeURIComponent(tokenMatch[1])}`,
          ...(SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {}),
        },
      })
      if (res.ok) {
        const user = await res.json()
        if (isOwnerAccount(user)) return user
      }
    }
  } catch {}

  return null
}

function clearSupabaseSession() {
  try {
    const keysToRemove = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        keysToRemove.push(key)
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k))
  } catch {}
}

// One-time platform wiring, run from the owner's session.
async function ownerSetup() {
  if (!auth.isAppOwner()) return
  const [t, u] = await Promise.all([team.groupId(), team.usersGroupId()])
  await db.upsertShared('app_config', { team_gid: t, users_gid: u }, 'main', { visibleTo: 'public' })
  // الموافقة التلقائية على العميل شغالة افتراضيًا (الإدارة تقدر تقفلها من الإعدادات)
  const cfg = await db.getShared('settings', 'main').catch(() => null)
  const regClosed = cfg?.registration_open === false
  if (cfg?.customer_auto_approve == null && !regClosed) {
    await team.setSignup({ signup: 'anyone', signupRoles: ['customer', 'merchant', 'captain'], defaultRole: 'customer' }).catch(() => {})
    await db.upsertShared('settings', { customer_auto_approve: true }, 'main', { visibleTo: 'public' }).catch(() => {})
  }
  // كباتن المتاجر: الكابتن يسجل بنفسه من لينك المتجر، وصاحب المتجر هو اللي بيوافق
  if (!localStorage.getItem('qareeb_crew_v1') && !regClosed) {
    const c = await team.config().catch(() => null)
    const mode = c?.signup?.signup === 'approval' ? 'approval' : c?.signup?.signup === 'invite' ? 'invite' : 'anyone'
    await team.setSignup({ signup: mode, signupRoles: ['customer', 'merchant', 'captain'], defaultRole: 'customer' })
      .then(() => localStorage.setItem('qareeb_crew_v1', '1')).catch(() => {})
  }
  // إعدادات الدخول (مرة واحدة): زرار Google للعميل مقفول، والتسجيل مفتوح للكل
  if (!localStorage.getItem('qareeb_login_v2')) {
    try {
      await db.upsertShared('settings', { google_customer_login: false, customer_auto_approve: true }, 'main', { visibleTo: 'public' })
      if (!regClosed) await team.setSignup({ signup: 'anyone', signupRoles: ['customer', 'merchant', 'captain'], defaultRole: 'customer' })
      localStorage.setItem('qareeb_login_v2', '1')
    } catch {}
  }
  // دور «المدير» لازم يكون له صلاحيات كاملة على الفريق (يشوف ويعدّل ويدير الحسابات)
  // — بنتأكد منها كل مرة تفتح اللوحة بحساب صاحب التطبيق، عشان ميفضلش بدون صلاحيات.
  await grantManagerPowers()
  if (localStorage.getItem('qareeb_setup_v1')) return
  await team.setLoginConfig({ loginName: 'phone' }).catch(() => {})
  await team.syncRoles(TEAM_ROLES.map((r) => ({ name: r.name, powers: r.powers }))).catch(() => {})
  localStorage.setItem('qareeb_setup_v1', '1')
}

// نظام الإشعارات وخطوات الطلب الجديدة — بيتجهز مرة واحدة من حساب صاحب التطبيق
async function notifySetup() {
  if (!auth.isAppOwner()) return
  if (localStorage.getItem('qareeb_notif_v2')) return
  const ownerId = auth.getCurrentUser()?.id
  const teamGid = await team.groupId()
  // نشيل الربط القديم ونعمله من جديد بالخطوات الجديدة
  const old = await triggers.list().catch(() => [])
  for (const t of old || []) {
    const mine = (t.collection === 'jobs' && (t.action === 'update' || t.action === 'push'))
      || (t.collection === 'notifications' && t.action === 'push')
    if (mine) await triggers.remove(t.id).catch(() => {})
  }
  // أول ما كابتن يقبل الطلب → اسمه ورقمه يظهروا على الطلب (للمتجر والعميل والإدارة)
  await triggers.create({
    collection: 'jobs', on: ['update'], when: { status: 'accepted' }, action: 'update',
    target: { collection: 'orders', id: '{{order_id}}' },
    data: { captain_id: '{{captain_id}}', captain_name: '{{captain_name}}', captain_phone: '{{captain_phone}}' },
  })
  // خطوات الكابتن → حالة الطلب عند العميل والمتجر والإدارة
  for (const s of ['picked_up', 'on_the_way', 'arrived', 'delivered']) {
    await triggers.create({
      collection: 'jobs', on: ['update'], when: { status: s }, action: 'update',
      target: { collection: 'orders', id: '{{order_id}}' },
      data: { status: s, captain_id: '{{captain_id}}', captain_name: '{{captain_name}}', captain_phone: '{{captain_phone}}', [`${s}_at`]: '$now' },
    })
  }
  // المتجر استلم الطلب → إشعار موبايل لكل الكباتن
  await triggers.create({
    collection: 'jobs', on: ['insert'], action: 'push',
    title: 'المتجر استلم الطلب وبيجهزه', body: 'طلب #{{order_no}} · {{store_name}} · الحالة: جاري التجهيز',
    url: '#/captain', sound: 'bell', target: { groupId: teamGid, role: 'captain' },
  })
  // أي إشعار للإدارة → إشعار موبايل لصاحب التطبيق
  if (ownerId) {
    await triggers.create({
      collection: 'notifications', on: ['insert'], when: { to_role: 'admin' }, action: 'push',
      title: '{{title}}', body: '{{body}}', url: '#/admin', sound: 'bell', target: { userId: ownerId },
    })
  }
  localStorage.setItem('qareeb_notif_v2', '1')
}

// إلغاء الطلب → توصيلة الكابتن بتتلغي معاه (حتى لو العميل هو اللي لغى)
async function cancelSetup() {
  if (!auth.isAppOwner()) return
  if (localStorage.getItem('qareeb_cancel_v1')) return
  const list = await triggers.list().catch(() => null)
  if (!list) return
  const exists = list.some((t) => t.collection === 'orders' && t.action === 'update' && JSON.stringify(t.when || t.config?.when || {}).includes('canceled'))
  if (!exists) {
    await triggers.create({
      collection: 'orders', on: ['update'], when: { status: 'canceled' }, action: 'update',
      target: { collection: 'jobs', id: '{{id}}' },
      data: { status: 'canceled' },
    })
  }
  localStorage.setItem('qareeb_cancel_v1', '1')
}

const SECTIONS = [
  { id: 'approvals', label: 'الموافقات', icon: UserCheck },
  { id: 'orders', label: 'الطلبات', icon: ReceiptText },
  { id: 'bookings', label: 'الحجوزات', icon: CalendarClock },
  { id: 'stores', label: 'المتاجر', icon: Store },
  { id: 'people', label: 'العملاء والكباتن', icon: Users },
  { id: 'captains', label: 'كباتن المتاجر', icon: Bike },
  { id: 'governorates', label: 'المحافظات', icon: Map },
  { id: 'zones', label: 'المناطق', icon: MapPinned },
  { id: 'districts', label: 'الأحياء', icon: Building2 },
  { id: 'categories', label: 'فئات المتاجر', icon: LayoutGrid },
  { id: 'banners', label: 'البانرات', icon: ImageIcon },
  { id: 'ctas', label: 'أزرار الإجراءات', icon: MousePointerClick },
  { id: 'settings', label: 'الإعدادات', icon: Settings2 },
]

export default function AdminApp() {
  const me = useMe()
  const navigate = useNavigate()
  const [can, setCan] = useState(null)
  const [sbUser, setSbUser] = useState(() => readStoredSupabaseUser())
  const [sbChecked, setSbChecked] = useState(() => Boolean(readStoredSupabaseUser()))

  useEffect(() => {
    let alive = true

    const syncUser = async () => {
      const found = await fetchLiveSupabaseUser()
      if (!alive) return
      if (found) setSbUser(found)
      setSbChecked(true)
    }

    syncUser()
    window.addEventListener('hashchange', syncUser)
    window.addEventListener('storage', syncUser)

    return () => {
      alive = false
      window.removeEventListener('hashchange', syncUser)
      window.removeEventListener('storage', syncUser)
    }
  }, [])

  const ownerBySupabase = isOwnerAccount(sbUser)

  useEffect(() => {
    if (ownerBySupabase) {
      setCan(true)
      return
    }
    if (!me.user) {
      setCan(null)
      return
    }
    team.canManage()
      .then((allowed) => setCan(Boolean(allowed)))
      .catch(() => setCan(false))
  }, [me.user, ownerBySupabase])

  useEffect(() => {
    if (can && auth.isAppOwner()) {
      ownerSetup().catch(() => {})
      notifySetup().catch(() => {})
      cancelSetup().catch(() => {})
    }
  }, [can])

  const brand = useBrand()

  const handleSignOut = async () => {
    clearSupabaseSession()
    try { await team.logout() } catch {}
    setSbUser(null)
    setCan(null)
  }

  if (me.loading && !sbChecked) return <PageLoader />

  if (!me.user && !ownerBySupabase) {
    return (
      <TeamLogin
        fullScreen
        appName={`${brand.name} - الإدارة`}
        bgClassName="bg-white"
        brand={
          <div className="mb-2">
            <Brand small />
            <p className="text-center text-stone-500 mt-2">لوحة الإدارة</p>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => navigate('/admin/privacy')}
                className="min-h-[44px] mt-3 inline-flex items-center gap-1.5 text-primary font-bold underline underline-offset-4"
              >
                <ShieldCheck className="w-4 h-4" />
                سياسة الخصوصية
              </button>
            </div>
          </div>
        }
        onSignedIn={() => {}}
      />
    )
  }

  if (can === null && !ownerBySupabase) return <PageLoader />

  if (!can && !ownerBySupabase) {
    return (
      <div className="h-full flex items-center justify-center p-6 text-center">
        <div className="max-w-sm">
          <ShieldAlert className="w-14 h-14 text-primary mx-auto" />
          <p className="font-display font-extrabold text-[22px] text-primary mt-3">مش مسموح لحسابك</p>
          <p className="text-stone-500 mt-2">لوحة الإدارة لصاحب التطبيق والمديرين بس.</p>
          <Btn variant="soft" className="w-full mt-5" onClick={handleSignOut}>
            <LogOut className="w-5 h-5" />
            تسجيل الخروج
          </Btn>
        </div>
      </div>
    )
  }

  return <AdminShell onSignOut={handleSignOut} />
}

function AdminShell({ onSignOut }) {
  const brand = useBrand()
  const navigate = useNavigate()
  const [sec, setSec] = useState('approvals')
  const { data: govs } = useLiveShared('governorates', { order: 'sort' })
  const { data: zones } = useLiveShared('zones', { order: 'name' })
  const { data: cats } = useLiveShared('categories', { order: 'sort' })
  const { data: allStores } = useLiveShared('stores', { order: 'name' })
  const govName = (id) => govs.find((g) => g.id === id)?.name_ar || '—'
  const zoneById = Object.fromEntries(zones.map((z) => [z.id, z]))

  // إشعارات الإدارة + تنبيه الطلبات اللي العميل ماأكدش استلامها خلال 10 دقايق
  const notes = useMyNotes({ to_role: 'admin' })
  const { data: delivered } = useLiveShared('orders', { filters: { status: 'delivered' }, order: '-updatedAt', limit: 100 })
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  const overdue = delivered.filter((o) => {
    const at = new Date(o.delivered_at).getTime()
    return Number.isFinite(at) && now - at >= 10 * 60 * 1000
  })
  const overdueItems = overdue.map((o) => ({
    id: 'overdue:' + o.id, title: 'طلب لم يتم تأكيد استلامه',
    body: `طلب #${o.order_no} · ${o.store_name} · الحالة: اتسلّم ومستني تأكيد العميل`,
    createdAt: new Date(new Date(o.delivered_at).getTime() + 10 * 60 * 1000).toISOString(),
  }))
  const feed = [...overdueItems, ...notes.items].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  const hub = useNotificationHub({ items: feed, ready: notes.ready, seenKey: 'admin', onOpenItem: () => setSec('orders') })

  let body = null
  if (sec === 'approvals') body = <AdminApprovals />
  else if (sec === 'orders') body = <AdminOrders />
  else if (sec === 'bookings') body = <AdminBookings />
  else if (sec === 'stores') body = <AdminStores />
  else if (sec === 'people') body = <AdminPeople />
  else if (sec === 'captains') body = <AdminCaptains />
  else if (sec === 'governorates') body = (
    <AdminCrud key="g" collection="governorates" title="المحافظات" order="sort"
      emptyText="ضيف أول محافظة"
      fields={[
        { key: 'name_ar', label: 'الاسم بالعربي', required: true },
        { key: 'name_en', label: 'الاسم بالإنجليزي', ltr: true },
        { key: 'image', label: 'صورة', type: 'image' },
        { key: 'default_delivery_fee', label: 'رسوم التوصيل الافتراضية (ج.م)', type: 'number' },
        { key: 'sort', label: 'الترتيب', type: 'number' },
        { key: 'is_active', label: 'مفعّلة (غير كده تظهر «قريبًا»)', type: 'bool' },
      ]}
      render={(r) => <><p className="font-bold text-[18px]">{r.name_ar}</p><p className="text-stone-500 text-[16px]">{r.name_en}{r.is_active ? '' : ' · قريبًا'}</p></>} />
  )
  else if (sec === 'zones') body = (
    <AdminCrud key="z" collection="zones" title="المناطق ورسوم التوصيل" order="name"
      emptyText="ضيف المناطق ورسوم التوصيل لكل منطقة"
      fields={[
        { key: 'governorate_id', label: 'المحافظة', type: 'select', required: true, options: govs.map((g) => ({ value: g.id, label: g.name_ar })) },
        { key: 'name', label: 'اسم المنطقة', required: true },
        { key: 'delivery_fee', label: 'رسوم التوصيل (ج.م)', type: 'number', required: true },
        { key: 'estimated_time', label: 'الوقت المتوقع', hint: 'مثال: 30 - 45 دقيقة' },
        { key: 'is_active', label: 'مفعّلة', type: 'bool' },
      ]}
      render={(r) => <><p className="font-bold text-[18px]">{r.name}</p><p className="text-stone-500 text-[16px]">{govName(r.governorate_id)} · توصيل {egp(r.delivery_fee)}{r.estimated_time ? ` · ${r.estimated_time}` : ''}</p></>} />
  )
  else if (sec === 'districts') body = (
    <AdminCrud key="d" collection="districts" title="الأحياء" order="name"
      emptyText="ضيف الأحياء واربط كل حي بمنطقته"
      fields={[
        { key: 'zone_id', label: 'المنطقة', type: 'select', required: true, options: zones.map((z) => ({ value: z.id, label: `${z.name} — ${govName(z.governorate_id)}` })) },
        { key: 'name', label: 'اسم الحي', required: true },
        { key: 'is_active', label: 'مفعّل', type: 'bool' },
      ]}
      beforeSave={(v) => ({ ...v, governorate_id: zoneById[v.zone_id]?.governorate_id || '' })}
      render={(r) => <><p className="font-bold text-[18px]">{r.name}</p><p className="text-stone-500 text-[16px]">{zoneById[r.zone_id]?.name || '—'} · {zoneById[r.zone_id] ? egp(zoneById[r.zone_id].delivery_fee) : ''}</p></>} />
  )
  else if (sec === 'categories') body = (
    <AdminCrud key="c" collection="categories" title="فئات المتاجر" order="sort"
      fields={[
        { key: 'name', label: 'اسم الفئة', required: true },
        { key: 'image', label: 'صورة القسم', type: 'image', hint: 'صورة طبيعية مقاسها مربع' },
        {
          key: 'mode', label: 'نظام القسم', type: 'select', hint: 'سلة = المتجر بيبيع منتجات · صيدلية = طلب دواء بالروشتة · حجز = طلب حجز موعد بدل الإضافة',
          options: [{ value: '', label: 'تلقائي (حسب اسم القسم)' }, { value: 'shop', label: 'سلة عادية' }, { value: 'pharmacy', label: 'صيدلية (طلب دواء)' }, { value: 'booking', label: 'حجز مواعيد' }],
        },
        { key: 'icon', label: 'الأيقونة (إيموجي)', hint: 'مثال: 🍕' },
        { key: 'sort', label: 'الترتيب', type: 'number' },
        { key: 'is_active', label: 'مفعّلة', type: 'bool' },
      ]}
      render={(r) => <div className="flex items-center gap-3"><Img src={r.image} fallbackSrc={categoryPhotoFallbacks(r)} emoji={r.icon} className="w-14 h-14 rounded-2xl shrink-0" label={r.name} /><div className="min-w-0"><p className="font-bold text-[18px]">{r.name}</p><p className="text-stone-500 text-[15px]">{{ shop: 'سلة عادية', pharmacy: 'صيدلية (طلب دواء)', booking: 'حجز مواعيد' }[categoryMode(r)]}</p></div></div>} />
  )
  else if (sec === 'banners') body = <AdminBanners />
  else if (sec === 'settings') body = <AdminSettings />
  else if (sec === 'ctas') body = (
    <AdminCrud key="a" collection="ctas" title="أزرار الإجراءات" order="sort"
      emptyText="أزرار بتظهر للعميل في الصفحة الرئيسية (مثلًا: اتصل بخدمة العملاء)"
      fields={[
        { key: 'text', label: 'نص الزرار', required: true },
        { key: 'link', label: 'الرابط', ltr: true, required: true, hint: 'رابط موقع، أو tel:01xxxxxxxxx للاتصال' },
        { key: 'color', label: 'اللون', type: 'color' },
        { key: 'sort', label: 'الترتيب', type: 'number' },
        { key: 'is_active', label: 'مفعّل', type: 'bool' },
      ]}
      render={(r) => <div className="flex items-center gap-3 min-w-0"><span className="min-h-[40px] px-4 rounded-xl text-white font-bold flex items-center truncate max-w-full" style={{ background: r.color || '#0F5132' }}>{r.text}</span></div>} />
  )

  return (
    <div className="h-full flex flex-col md:flex-row">
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col border-l border-black/5 bg-secondary/60 p-4 overflow-y-auto">
        <div className="px-2 py-3"><span className="font-display font-extrabold text-3xl text-primary">{brand.name}</span><span className="text-stone-500 mr-2">الإدارة</span></div>
        <nav className="space-y-1 mt-2">
          {SECTIONS.map((s) => (
            <button key={s.id} onClick={() => setSec(s.id)} className={`w-full min-h-[48px] px-3 rounded-xl flex items-center gap-2.5 font-bold transition ${sec === s.id ? 'bg-primary text-white' : 'text-stone-700 hover:bg-white'}`}>
              <s.icon className="w-5 h-5" />{s.label}
            </button>
          ))}
        </nav>
        <button onClick={hub.openSheet} className="mt-4 min-h-[48px] px-3 rounded-xl flex items-center gap-2.5 font-bold text-stone-700 hover:bg-white">
          <Bell className="w-5 h-5" />الإشعارات
          {hub.unread > 0 && <span className="mr-auto min-w-[22px] h-[22px] px-1.5 rounded-full bg-red-600 text-white text-[12px] flex items-center justify-center">{hub.unread}</span>}
        </button>
        <button onClick={() => navigate('/admin/privacy')} className="mt-auto min-h-[48px] px-3 rounded-xl flex items-center gap-2 text-stone-500 hover:bg-white font-bold"><ShieldCheck className="w-5 h-5" />سياسة الخصوصية</button>
        <button onClick={onSignOut} className="min-h-[48px] px-3 rounded-xl flex items-center gap-2 text-stone-500 hover:bg-white font-bold"><LogOut className="w-5 h-5" />خروج</button>
      </aside>
      <div className="md:hidden shrink-0 bg-primary text-white pt-[calc(env(safe-area-inset-top,0px)+0.5rem)]">
        <div className="flex items-center justify-between px-4 pb-2">
          <span className="font-display font-extrabold text-2xl truncate">{brand.name} · الإدارة</span>
          <div className="flex items-center gap-2 shrink-0">
            <BellButton unread={hub.unread} onClick={hub.openSheet} tone="onPrimary" className="!rounded-full" />
            <button onClick={() => navigate('/admin/privacy')} className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center" aria-label="سياسة الخصوصية"><ShieldCheck className="w-5 h-5" /></button>
            <button onClick={onSignOut} className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center" aria-label="خروج"><LogOut className="w-5 h-5" /></button>
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto px-4 pb-3">
          {SECTIONS.map((s) => (
            <button key={s.id} onClick={() => setSec(s.id)} className={`shrink-0 min-h-[42px] px-3.5 rounded-full font-bold text-[16px] flex items-center gap-1.5 ${sec === s.id ? 'bg-white text-primary' : 'bg-white/10'}`}>
              <s.icon className="w-4 h-4" />{s.label}
            </button>
          ))}
        </div>
      </div>
      <main className="flex-1 min-w-0 min-h-0 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)]">
          {overdue.length > 0 && (
            <div className="rounded-2xl bg-red-50 text-red-800 p-4 mb-5">
              <p className="font-extrabold text-[18px] flex items-center gap-2"><AlertTriangle className="w-5 h-5" />طلب لم يتم تأكيد استلامه ({overdue.length})</p>
              <p className="text-[15px] mt-1">الكابتن سلّم الطلبات دي والعميل ماأكدش الاستلام خلال 10 دقايق.</p>
              <div className="mt-3 space-y-2">
                {overdue.slice(0, 10).map((o) => (
                  <div key={o.id} className="bg-white rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-stone-800">
                    <span className="min-w-0"><b>طلب #{o.order_no}</b> · {o.store_name} · <span className="text-stone-500">اتسلّم {fmtDate(o.delivered_at)}</span></span>
                    {o.customer_phone && <a href={`tel:${o.customer_phone}`} className="min-h-[40px] px-3 rounded-xl bg-red-50 text-red-700 font-bold inline-flex items-center gap-1.5" dir="ltr"><Phone className="w-4 h-4" />{o.customer_phone}</a>}
                  </div>
                ))}
              </div>
            </div>
          )}
          {body}
        </div>
      </main>
      {hub.ui}
    </div>
  )
}