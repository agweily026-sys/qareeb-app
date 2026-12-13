import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ReceiptText, Package, Store as StoreIcon, LogOut, Phone, MapPin, FileText, EyeOff, Pill, CalendarClock, FileImage, Check, X, Send, AlertTriangle, RefreshCw, ShieldCheck, Bike, Plus, Pencil, Trash2, UserRound, Copy, Share2, UserCheck, ChevronLeft, Search } from 'lucide-react'
import { social } from '../../lib/social'
import { share } from '../../lib/share'
import OrderDetailsSheet from '../../components/OrderDetails'
import { db } from '../../lib/db'
import { team } from '../../lib/team'
import { useLiveShared } from '../../lib/useLive'
import RoleGate from '../../components/RoleGate'
import StoreForm from '../../components/StoreForm'
import ProductsManager from '../../components/ProductsManager'
import { Btn, Img, Confirm, Empty, PageLoader, Field, ImageUpload, Sheet, toast, SearchBox } from '../../components/ui'
import {
  egp, fmtDate, getGids, errText, ORDER_LABEL, BOOKING_LABEL, BOOKING_ACTIONS, acceptOrder, orderStatusLabel,
  useOrdersBlockAll, categoryMode, isStoreActive, subEndDate, subDaysLeft, dateOnly, useBrand,
  VEHICLES, vehicleLabel, normalizePhone, phoneError, crewGroupFor, captainLinkFor, orderMatches,
  PREP_STAGES, prepStageOf,
} from '../../shared'
import { sendNotes, NOTE } from '../../notify'
import { useNotificationHub, useMyNotes, BellButton, SoundToggle } from '../../components/Notifications'

// المتجر استلم الطلب ← العميل + الإدارة (الكباتن بيوصلهم من السيرفر)
function notifyPreparing(o, uid) {
  return sendNotes(o, uid, [
    { role: 'customer', userId: o.customer_id, title: NOTE.preparingCustomer, status: 'جاري التجهيز', kind: 'preparing' },
    { role: 'admin', title: NOTE.preparingStaff, status: 'جاري التجهيز', kind: 'preparing' },
  ])
}

export default function MerchantApp() {
  const brand = useBrand()
  return (
    <RoleGate appName={`${brand.name} - التاجر`} subtitle="تطبيق أصحاب المتاجر" role="merchant" roleLabel="صاحب متجر">
      {(me) => <MerchantHome me={me} />}
    </RoleGate>
  )
}

function MerchantHome({ me }) {
  const uid = me.user.id
  const { data: stores, loading } = useLiveShared('stores', { filters: { owner_id: uid } })
  const { data: cats } = useLiveShared('categories')
  const [tab, setTab] = useState('orders')
  const [saving, setSaving] = useState(false)
  const store = stores[0]
  const cat = cats.find((c) => c.id === store?.category_id)
  const mode = categoryMode(cat)

  if (loading) return <PageLoader />

  const createStore = async (data) => {
    setSaving(true)
    try {
      const gids = await getGids()
      await db.insertShared('stores', { ...data, owner_id: uid, suspended: false }, undefined, { groupId: gids.users, visibleTo: 'public' })
      toast('تم تسجيل المتجر ✓')
    } catch (e) { toast(errText(e)) } finally { setSaving(false) }
  }

  if (!store) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] pb-16">
          <Header name={me.member?.displayName} />
          <h1 className="font-display font-extrabold text-[26px] text-primary mt-4">سجّل متجرك</h1>
          <p className="text-stone-500 mb-5">املأ بيانات متجرك وحدد مكانه على الخريطة عشان يظهر للعملاء.</p>
          <StoreForm onSave={createStore} saving={saving} submitText="تسجيل المتجر" />
        </div>
      </div>
    )
  }

  const tabs = [
    { id: 'orders', label: 'الطلبات', icon: ReceiptText },
    ...(mode === 'pharmacy' ? [{ id: 'rx', label: 'طلبات دواء', icon: Pill }] : []),
    ...(mode === 'booking' ? [{ id: 'bookings', label: 'الحجوزات', icon: CalendarClock }] : []),
    ...(mode !== 'booking' ? [{ id: 'products', label: 'المنتجات', icon: Package }] : []),
    { id: 'captains', label: 'كباتني', icon: Bike },
    { id: 'store', label: 'المتجر', icon: StoreIcon },
  ]
  const activeTab = tabs.some((t) => t.id === tab) ? tab : 'orders'
  const hidden = store.lat == null || !(store.address || '').trim()

  return (
    <div className="h-full flex flex-col">
      <MerchantNotes uid={uid} onOpen={() => setTab('orders')} />
      <div className="bg-primary text-white shrink-0">
        <div className="max-w-4xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Img src={store.logo} label={store.name} className="w-12 h-12 rounded-2xl shrink-0" />
              <div className="min-w-0">
                <p className="font-display font-extrabold text-[20px] truncate">{store.name}</p>
                <p className="text-white/70 text-[16px]">{store.suspended ? 'موقوف من الإدارة' : store.is_open ? 'مفتوح' : 'مقفول'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <MerchantBell />
              <OpenSwitch store={store} />
            </div>
          </div>
          <div className="flex gap-2 mt-3 overflow-x-auto">
            {tabs.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} className={`flex-1 shrink-0 min-h-[46px] px-3 rounded-2xl font-bold flex items-center justify-center gap-1.5 transition ${activeTab === t.id ? 'bg-white text-primary' : 'bg-white/10 hover:bg-white/20'}`}>
                <t.icon className="w-5 h-5" />{t.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 md:px-8 py-5 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)]">
          <SubNotice store={store} uid={uid} />
          {store.suspended && <div className="rounded-2xl bg-red-50 text-red-800 p-4 mb-4 font-semibold">متجرك موقوف من الإدارة ومش ظاهر للعملاء. تواصل مع الإدارة.</div>}
          {hidden && !store.suspended && <div className="rounded-2xl bg-amber-50 text-amber-900 p-4 mb-4 font-semibold">متجرك مش ظاهر للعملاء: حدد الموقع على الخريطة واكتب العنوان من تبويب «المتجر».</div>}
          {activeTab === 'orders' && <MerchantOrders uid={uid} storeId={store.id} blocked={!!store.orders_blocked} />}
          {activeTab === 'rx' && <RxOrders uid={uid} />}
          {activeTab === 'bookings' && <ShopBookings uid={uid} />}
          {activeTab === 'products' && <ProductsManager storeId={store.id} ownerId={uid} />}
          {activeTab === 'captains' && <StoreCaptains store={store} uid={uid} />}
          {activeTab === 'store' && <StoreTab store={store} />}
        </div>
      </div>
    </div>
  )
}

// تنبيه الاشتراك: قبل النهاية بيوم + زرار تجديد شهر
function SubNotice({ store, uid }) {
  const { data: renewals } = useLiveShared('renewals', { filters: { store_id: store.id }, order: '-createdAt', limit: 5 })
  const [busy, setBusy] = useState(false)
  if (!store.is_private) return null
  const pending = (renewals || []).find((r) => r.status === 'pending')
  const end = subEndDate(store)
  const active = isStoreActive(store)
  const left = subDaysLeft(store)

  const renew = async () => {
    setBusy(true)
    try {
      const gids = await getGids()
      await db.insertShared('renewals', {
        store_id: store.id,
        store_name: store.name,
        owner_id: uid,
        status: 'pending',
        months: 1,
        current_end: store.sub_end || '',
      }, undefined, { groupId: gids.users, visibleTo: 'creator-and-admin' })
      toast('تم إرسال طلب التجديد للإدارة ✓')
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  const box = !active
    ? 'bg-red-50 text-red-800'
    : left != null && left <= 1
      ? 'bg-amber-50 text-amber-900'
      : 'bg-white text-stone-700'

  return (
    <div className={`rounded-2xl p-4 mb-4 ${box}`}>
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-2xl bg-white/70 flex items-center justify-center shrink-0">
          {active ? <CalendarClock className="w-5 h-5 text-primary" /> : <AlertTriangle className="w-5 h-5" />}
        </span>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-[17px]">
            {!active ? 'اشتراكك انتهى — متجرك مش ظاهر للعملاء' : left === 0 ? 'اشتراكك بينتهي النهاردة' : left === 1 ? 'اشتراكك هينتهي بكره' : 'اشتراكك شغال'}
          </p>
          <p className="text-[16px] mt-1 leading-relaxed">
            {end ? `الاشتراك لحد ${dateOnly(end)}` : 'مفيش تاريخ اشتراك محدد'}
            {active && left != null && left > 1 ? ` · فاضل ${left} يوم` : ''}
          </p>
        </div>
      </div>
      <div className="mt-3">
        {pending ? (
          <p className="font-bold text-[16px] inline-flex items-center gap-2"><Check className="w-4 h-4" />طلب التجديد مبعوت — مستني موافقة الإدارة</p>
        ) : (
          <Btn className="w-full" busy={busy} onClick={renew}><RefreshCw className="w-5 h-5" />تجديد شهر</Btn>
        )}
      </div>
    </div>
  )
}

// إشعارات صاحب المتجر — مركز واحد وزرار الجرس بيفتحه
const merchantHubBus = { open: null, unread: 0, subs: new Set() }
function MerchantNotes({ uid, onOpen }) {
  const notes = useMyNotes({ to_user: uid })
  const hub = useNotificationHub({ items: notes.items, ready: notes.ready, seenKey: 'merchant:' + uid, onOpenItem: onOpen })
  merchantHubBus.open = hub.openSheet
  React.useEffect(() => { merchantHubBus.unread = hub.unread; merchantHubBus.subs.forEach((f) => f()) }, [hub.unread])
  return hub.ui
}
function MerchantBell() {
  const [, force] = useState(0)
  React.useEffect(() => { const f = () => force((n) => n + 1); merchantHubBus.subs.add(f); return () => merchantHubBus.subs.delete(f) }, [])
  return <BellButton unread={merchantHubBus.unread} onClick={() => merchantHubBus.open?.()} tone="onPrimary" />
}

function Header({ name }) {
  const brand = useBrand()
  const navigate = useNavigate()
  return (
    <div className="flex items-center justify-between">
      <span className="font-display font-extrabold text-2xl text-primary">{brand.name} <span className="text-stone-400 text-base">للتجار</span></span>
      <div className="flex items-center gap-1 shrink-0">
      <button onClick={() => navigate('/merchant/privacy')} className="w-11 h-11 rounded-xl text-stone-500 flex items-center justify-center hover:bg-secondary" aria-label="سياسة الخصوصية" title="سياسة الخصوصية"><ShieldCheck className="w-5 h-5" /></button>
      <button onClick={() => team.logout()} className="min-h-[44px] px-3 rounded-xl text-stone-500 flex items-center gap-1.5 hover:bg-secondary"><LogOut className="w-4 h-4" />{name ? 'خروج' : ''}</button>
      </div>
    </div>
  )
}

function OpenSwitch({ store }) {
  const [busy, setBusy] = useState(false)
  const flip = async () => {
    setBusy(true)
    try { await db.updateShared('stores', store.id, { is_open: !store.is_open }) } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <button onClick={flip} disabled={busy} className={`shrink-0 min-h-[44px] px-4 rounded-full font-bold transition ${store.is_open ? 'bg-white text-primary' : 'bg-white/15 text-white'}`}>
      {store.is_open ? 'اقفل المتجر' : 'افتح المتجر'}
    </button>
  )
}

function MerchantOrders({ uid, storeId, blocked }) {
  const blockAll = useOrdersBlockAll()
  if (blocked || blockAll) {
    return <Empty icon={EyeOff} title="عرض الطلبات موقوف من الإدارة" text="الإدارة بتتابع طلبات متجرك دلوقتي. للاستفسار تواصل مع الإدارة." />
  }
  return <MerchantOrdersList uid={uid} storeId={storeId} />
}

function MerchantOrdersList({ uid, storeId }) {
  const { data, loading } = useLiveShared('orders', { filters: { merchant_id: uid }, order: '-createdAt', limit: 200 })
  const [busyId, setBusyId] = useState('')
  const [rejecting, setRejecting] = useState(null)
  const [openId, setOpenId] = useState('')
  const [pick, setPick] = useState({})
  const [q, setQ] = useState('')
  const { data: captains } = useLiveShared('store_captains', { filters: { store_id: storeId }, order: 'name' })
  const crew = (captains || []).filter((c) => c.is_active !== false && !c.suspended)
  if (loading) return <PageLoader />
  const opened = data.find((o) => o.id === openId) || null

  // اختيار الكابتن: كل الكباتن المتاحين / كباتن المتجر / كابتن معيّن
  // كباتن المتجر الخاصين (اللي سجلوا من لينك المتجر) بيوصلهم الطلب من مجموعة المتجر بس.
  const isCrew = (c) => !!(c.crew_gid && c.user_id)
  const dispatchFor = (v) => {
    if (!v) return { mode: 'open' }
    if (v === 'mine') {
      const members = crew.filter(isCrew)
      if (members.length) return { mode: 'crew', gid: members[0].crew_gid, uids: members.map((c) => c.user_id), single: false }
      return { mode: 'targeted', phones: crew.map((c) => c.phone).filter(Boolean) }
    }
    const c = crew.find((x) => x.id === v)
    if (c && isCrew(c)) return { mode: 'crew', gid: c.crew_gid, uids: [c.user_id], single: true }
    return c ? { mode: 'targeted', phones: [c.phone] } : { mode: 'open' }
  }

  const accept = async (o) => {
    setBusyId(o.id)
    try {
      await acceptOrder(o, uid, dispatchFor(pick[o.id]))
      toast('تم استلام الطلب — جهّزه والكباتن اتبلغوا ✓')
      notifyPreparing(o, uid)
    } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }
  const reject = async () => {
    const o = rejecting
    setBusyId(o.id)
    try { await db.updateShared('orders', o.id, { status: 'rejected' }, { expect: { status: 'new' } }); setRejecting(null) }
    catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }

  // البحث: رقم الطلب أو اسم العميل أو الكابتن
  const found = q.trim() ? data.filter((o) => orderMatches(o, q)) : data
  const fresh = found.filter((o) => o.status === 'new')
  const active = found.filter((o) => ['confirmed', 'picked_up', 'on_the_way', 'arrived'].includes(o.status))
  const done = found.filter((o) => ['delivered', 'completed', 'rejected', 'canceled'].includes(o.status))

  if (!data.length) return <Empty icon={ReceiptText} title="لسه مفيش طلبات" text="الطلبات الجديدة هتظهر هنا على طول" />

  const Section = ({ title, list, children }) => list.length > 0 && (
    <section className="mb-6">
      <h2 className="font-display font-extrabold text-[20px] text-primary mb-3">{title} ({list.length})</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{children}</div>
    </section>
  )
  const Card = ({ o, actions }) => (
    <div className={`card p-4 ${o.status === 'new' ? 'ring-2 ring-primary' : ''}`}>
      <div className="flex justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-[18px]">طلب #{o.order_no}</p>
          <p className="text-stone-500 text-[16px]">{fmtDate(o.createdAt)} · {o.district_name}</p>
        </div>
        <span className={`shrink-0 h-fit text-[13px] font-bold rounded-full px-3 py-1 ${o.status === 'canceled' || o.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-white text-primary'}`}>{o.status === 'delivered' ? 'اتسلّم للعميل' : orderStatusLabel(o)}</span>
      </div>
      {o.status === 'canceled' && o.cancel_reason && <p className="mt-2 rounded-xl bg-red-50 text-red-800 px-3 py-2 text-[15px] font-semibold break-words">السبب: {o.cancel_reason}</p>}
      {o.bundle_id && <p className="mt-2 rounded-xl bg-amber-50 text-amber-900 px-3 py-2 text-[15px] font-semibold">طلب مجمع من {Number(o.bundle_size) || 2} متاجر — اللي قدامك جزء متجرك بس، وكابتن التطبيق بيجمعه من كل المتاجر.</p>}
      <div className="mt-2 space-y-1 text-[16px]">
        {(o.items || []).map((i) => <div key={i.id} className="flex justify-between gap-2"><span className="break-words min-w-0">{i.qty} × {i.name}</span><span className="shrink-0">{egp(i.price * i.qty)}</span></div>)}
      </div>
      <div className="flex justify-between mt-2 pt-2 border-t border-black/5 font-bold"><span>الإجمالي للمنتجات</span><span className="text-primary">{egp(o.subtotal)}</span></div>
      {o.notes && <p className="text-stone-600 mt-1 text-[16px] break-words">ملاحظات: {o.notes}</p>}
      {o.captain_name && <p className="text-stone-600 mt-1 text-[16px]">الكابتن: <b>{o.captain_name}</b> {o.captain_phone && <a className="text-primary underline" href={`tel:${o.captain_phone}`} dir="ltr">{o.captain_phone}</a>}</p>}
      <Btn variant="outline" className="w-full mt-3" onClick={() => setOpenId(o.id)}><FileText className="w-5 h-5" />التفاصيل كاملة · نسخ / طباعة</Btn>
      {actions}
    </div>
  )

  return (
    <>
      <SearchBox value={q} onChange={setQ} placeholder="ابحث برقم الطلب أو اسم العميل أو الكابتن" className="mb-4" />
      {q.trim() !== '' && found.length === 0 && (
        <Empty icon={Search} title="مفيش نتائج" text="جرّب رقم الطلب أو اسم العميل أو رقم الكابتن" />
      )}
      <Section title="طلبات جديدة" list={fresh}>
        {fresh.map((o) => (
          <Card key={o.id} o={o} actions={
            <div className="mt-3">
              {!o.bundle_id && (<>
              <span className="block font-bold text-[15px] text-stone-700 mb-1.5">ابعت الطلب لمين؟</span>
              <select className="field !min-h-[48px]" value={pick[o.id] || ''} onChange={(e) => setPick((p) => ({ ...p, [o.id]: e.target.value }))}>
                <option value="">كل الكباتن المتاحين</option>
                {crew.length > 0 && <option value="mine">كل كباتني ({crew.length})</option>}
                {crew.map((c) => <option key={c.id} value={c.id}>{c.name} · {vehicleLabel(c.vehicle)}</option>)}
              </select>
              </>)}
              <div className="flex gap-2 mt-2">
                <Btn className="flex-1" busy={busyId === o.id} onClick={() => accept(o)}>استلام الطلب</Btn>
                <Btn variant="danger" className="flex-1" disabled={busyId === o.id} onClick={() => setRejecting(o)}>رفض</Btn>
              </div>
            </div>
          } />
        ))}
      </Section>
      <Section title="جاري التنفيذ" list={active}>{active.map((o) => <Card key={o.id} o={o} actions={<>
        {o.status === 'confirmed' && <PrepControl o={o} uid={uid} />}
        {!o.bundle_id && <StageControl o={o} uid={uid} />}
      </>} />)}</Section>
      <Section title="طلبات سابقة" list={done}>{done.map((o) => <Card key={o.id} o={o} />)}</Section>
      <OrderDetailsSheet order={opened} onClose={() => setOpenId('')} />
      <Confirm open={!!rejecting} title="رفض الطلب؟" text="العميل هيتبلغ إن الطلب اترفض." confirmText="رفض الطلب" danger
        busy={!!busyId} onClose={() => setRejecting(null)} onConfirm={reject} />
    </>
  )
}

// ── مراحل التجهيز قبل التسليم للكابتن: تم الاستلام ← جاري التجهيز ← جاهز (انتظار الكابتن) ──
function prepNotes(stage, o) {
  const no = { ...o, order_no: o.bundle_no || o.order_no }
  if (stage === 'preparing') return [no, [
    { role: 'customer', userId: o.customer_id, title: NOTE.preparingCustomer, status: 'جاري التجهيز', kind: 'prep_preparing' },
  ]]
  if (stage === 'ready') return [no, [
    { role: 'customer', userId: o.customer_id, title: NOTE.readyCustomer, status: 'جاهز — انتظار الكابتن', kind: 'prep_ready' },
    { role: 'admin', title: NOTE.readyStaff, status: 'جاهز — انتظار الكابتن', kind: 'prep_ready' },
    ...(o.captain_id ? [{ role: 'captain', userId: o.captain_id, title: NOTE.readyCaptain, status: 'جاهز للاستلام', kind: 'prep_ready' }] : []),
  ]]
  return [no, []]
}
function PrepControl({ o, uid }) {
  const [busy, setBusy] = useState('')
  const cur = prepStageOf(o)
  const idx = PREP_STAGES.findIndex((s) => s.key === cur)
  const setStage = async (key) => {
    if (key === cur || busy) return
    setBusy(key)
    try {
      await db.updateShared('orders', o.id, { prep_stage: key, prep_at: new Date().toISOString() }, { expect: { status: 'confirmed' } })
      // نفس المرحلة بتظهر للكابتن على التوصيلة
      await db.updateShared('jobs', o.id, { prep_stage: key }).catch(() => {})
      const [no, notes] = prepNotes(key, o)
      if (notes.length) sendNotes(no, uid, notes)
      toast(key === 'ready' ? 'الطلب جاهز — العميل والكابتن اتبلغوا ✓' : 'اتحدّثت مرحلة التجهيز ✓')
    } catch (e) {
      toast(e?.code === 'EXPECT_FAILED' ? 'الكابتن استلم الطلب خلاص أو الطلب اتغير' : errText(e))
    } finally { setBusy('') }
  }
  const next = PREP_STAGES[idx + 1]
  return (
    <div className="mt-3 pt-3 border-t border-black/5">
      <p className="font-bold text-[15px] text-stone-700 mb-2">مراحل التجهيز قبل الكابتن</p>
      <div className="grid grid-cols-3 gap-1.5">
        {PREP_STAGES.map((s, i) => (
          <button key={s.key} onClick={() => setStage(s.key)} disabled={!!busy}
            className={`min-h-[52px] rounded-2xl px-2 text-[13px] font-bold leading-tight transition ${i <= idx ? 'bg-primary text-white' : 'bg-stone-100 text-stone-500 hover:bg-stone-200'} ${s.key === cur ? 'ring-2 ring-offset-1 ring-primary' : ''}`}>
            {busy === s.key ? '...' : s.label}
          </button>
        ))}
      </div>
      {next && (
        <Btn className="w-full mt-3" busy={busy === next.key} onClick={() => setStage(next.key)}>
          {next.key === 'ready' ? <><Check className="w-5 h-5" />الطلب جاهز — انتظار الكابتن</> : next.label}
        </Btn>
      )}
      {cur === 'ready' && (
        <p className="mt-2 rounded-xl bg-secondary text-primary px-3 py-2 text-[15px] font-bold">
          {o.captain_name ? `الطلب جاهز — الكابتن ${o.captain_name} جاي يستلمه` : 'الطلب جاهز — مستنيين كابتن يستلمه'}
        </p>
      )}
    </div>
  )
}

// ── صاحب المتجر يحرّك مراحل الطلب بنفسه (لو بيوصّل بنفسه أو الكابتن ماحدّثش) ──
const STAGES = [
  { key: 'confirmed', label: 'عند المتجر' },
  { key: 'picked_up', label: 'في الطريق' },
  { key: 'arrived', label: 'وصل عند العميل' },
  { key: 'delivered', label: 'تم التوصيل' },
]
const NEXT_STAGE = {
  confirmed: { to: 'picked_up', label: 'الطلب خرج للتوصيل' },
  picked_up: { to: 'arrived', label: 'وصل عند العميل' },
  on_the_way: { to: 'arrived', label: 'وصل عند العميل' },
  arrived: { to: 'delivered', label: 'تم التوصيل' },
}
function stageNotes(to, o) {
  if (to === 'picked_up') return [
    { role: 'customer', userId: o.customer_id, title: NOTE.pickedUp, status: 'الكابتن في الطريق', kind: 'picked_up' },
    { role: 'admin', title: NOTE.pickedUp, status: 'الكابتن في الطريق', kind: 'picked_up' },
  ]
  if (to === 'arrived') return [{ role: 'customer', userId: o.customer_id, title: NOTE.arrived, status: 'الكابتن وصل', kind: 'arrived' }]
  if (to === 'delivered') return [{ role: 'customer', userId: o.customer_id, title: NOTE.confirmAsk, status: 'مستني تأكيد الاستلام', kind: 'delivered' }]
  return []
}
function StageControl({ o, uid }) {
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState(false)
  const n = NEXT_STAGE[o.status]
  const cur = o.status === 'on_the_way' ? 'picked_up' : o.status
  const idx = STAGES.findIndex((s) => s.key === cur)
  const go = async () => {
    setBusy(true)
    try {
      await db.updateShared('jobs', o.id, { status: n.to })
      sendNotes(o, uid, stageNotes(n.to, o))
      toast('اتحدّثت مرحلة الطلب ✓')
      setAsk(false)
    } catch (e) {
      toast(e?.code === 'RULE_DENIED' || e?.status === 403 ? 'المرحلة اتغيرت من شوية، استنى لحظة' : errText(e))
    } finally { setBusy(false) }
  }
  return (
    <div className="mt-3 pt-3 border-t border-black/5">
      <p className="font-bold text-[15px] text-stone-700 mb-2">مراحل الطلب</p>
      <div className="flex items-center gap-1">
        {STAGES.map((s, i) => (
          <React.Fragment key={s.key}>
            <span className={`flex-1 min-w-0 text-center text-[12px] font-bold rounded-full px-1.5 py-1 truncate ${i <= idx ? 'bg-primary text-white' : 'bg-stone-100 text-stone-500'}`}>{s.label}</span>
            {i < STAGES.length - 1 && <ChevronLeft className="w-3.5 h-3.5 text-stone-400 shrink-0" />}
          </React.Fragment>
        ))}
      </div>
      {n && (
        ask ? (
          <div className="flex gap-2 mt-3">
            <Btn className="flex-1" busy={busy} onClick={go}>تأكيد: {n.label}</Btn>
            <Btn variant="ghost" className="shrink-0" disabled={busy} onClick={() => setAsk(false)}>إلغاء</Btn>
          </div>
        ) : (
          <Btn variant="soft" className="w-full mt-3" onClick={() => setAsk(true)}>{n.label}</Btn>
        )
      )}
    </div>
  )
}

// ── طلبات دواء: الصيدلية تشوف الروشتة وتكتب السعر ──
function RxOrders({ uid }) {
  const { data, loading } = useLiveShared('rx_orders', { filters: { merchant_id: uid }, order: '-createdAt', limit: 100 })
  const [price, setPrice] = useState({})
  const [busyId, setBusyId] = useState('')
  if (loading) return <PageLoader />
  if (!data.length) return <Empty icon={Pill} title="لسه مفيش طلبات دواء" text="طلبات العملاء هتظهر هنا مع صورة الروشتة" />

  const sendPrice = async (rx) => {
    const v = Number(price[rx.id])
    if (!Number.isFinite(v) || v <= 0) return toast('اكتب سعر الطلب الأول')
    setBusyId(rx.id)
    try {
      await db.updateShared('rx_orders', rx.id, { price: v, price_at: new Date().toISOString() })
      toast('تم إرسال السعر للعميل ✓')
    } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }

  const dispatch = async (rx) => {
    setBusyId(rx.id)
    try {
      const rows = await db.selectShared('orders', { rx_id: rx.id }, { limit: 1 })
      if (!rows.length) throw { say: 'لسه مفيش طلب توصيل مرتبط، استنى لحظة وجرّب تاني' }
      await acceptOrder(rows[0], uid)
      toast('تم إرسال الطلب للكباتن ✓')
      notifyPreparing(rows[0], uid)
    } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }

  const waiting = data.filter((r) => r.price == null && r.status === 'new')
  const approved = data.filter((r) => r.status === 'confirmed')
  const rejected = data.filter((r) => r.status === 'rejected')

  return (
    <div>
      <div className="rounded-2xl bg-white p-4 mb-4 flex flex-wrap gap-x-4 gap-y-1 font-bold text-[16px]">
        <span className="text-amber-800">مستني سعر: {waiting.length}</span>
        <span className="text-primary">العميل وافق: {approved.length}</span>
        <span className="text-red-700">العميل رفض: {rejected.length}</span>
      </div>
      {rejected.length > 0 && (
        <div className="rounded-2xl bg-red-50 text-red-800 p-4 mb-3 font-bold text-[16px] leading-relaxed">
          إشعار: {rejected.length === 1 ? `العميل رفض السعر في طلب #${rejected[0].order_no} والطلب اتلغى` : `${rejected.length} عملاء رفضوا السعر`}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {data.map((rx) => (
          <div key={rx.id} className={`card p-4 ${rx.status === 'rejected' ? 'ring-2 ring-red-200' : ''}`}>
            <div className="flex justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-[18px]">طلب #{rx.order_no}</p>
                <p className="text-stone-500 text-[16px]">{fmtDate(rx.createdAt)}</p>
              </div>
              <span className={`shrink-0 h-fit text-[13px] font-bold rounded-full px-3 py-1 ${rx.status === 'rejected' ? 'bg-red-50 text-red-700' : rx.status === 'confirmed' ? 'bg-primary text-white' : 'bg-white text-primary'}`}>
                {rx.status === 'rejected' ? 'العميل رفض السعر' : rx.status === 'confirmed' ? 'العميل وافق' : rx.price == null ? 'مستني سعر' : 'السعر اتبعت'}
              </span>
            </div>

            <div className="mt-2 text-[16px] space-y-1">
              <p>العميل: <b>{rx.customer_name || '—'}</b> {rx.customer_phone && <a href={`tel:${rx.customer_phone}`} className="text-primary font-bold" dir="ltr">{rx.customer_phone}</a>}</p>
              <p className="flex gap-1.5"><MapPin className="w-4 h-4 mt-1 text-primary shrink-0" /><span className="break-words">{rx.district_name}{rx.zone_name ? ` — ${rx.zone_name}` : ''} · {rx.address}</span></p>
              {rx.notes && <p className="text-stone-600 break-words">ملاحظات: {rx.notes}</p>}
            </div>

            <div className="mt-2">
              <p className="font-bold text-[16px] text-primary">الأدوية المطلوبة</p>
              {(rx.items || []).length ? (
                <div className="text-[16px] space-y-0.5 mt-0.5">
                  {(rx.items || []).map((n, i) => <div key={i} className="break-words">• {n}</div>)}
                </div>
              ) : <p className="text-stone-500 text-[16px]">مفيش أسماء مكتوبة — شوف الروشتة.</p>}
            </div>

            {rx.prescription ? (
              <a href={rx.prescription} target="_blank" rel="noreferrer" className="mt-2 block">
                <Img src={rx.prescription} label="روشتة" className="w-full h-44 rounded-2xl" />
                <span className="mt-1 inline-flex items-center gap-1.5 text-primary font-bold text-[16px]"><FileImage className="w-4 h-4" />افتح صورة الروشتة بالحجم الكامل</span>
              </a>
            ) : (
              <p className="mt-2 text-stone-500 text-[16px]">مفيش صورة روشتة مرفوعة.</p>
            )}

            {rx.price == null ? (
              rx.status === 'new' ? (
                <div className="mt-3 pt-3 border-t border-black/5">
                  <Field label="اكتب السعر (ج.م)">
                    <input className="field" dir="ltr" inputMode="decimal" type="number" min="0"
                      value={price[rx.id] ?? ''} onChange={(e) => setPrice((p) => ({ ...p, [rx.id]: e.target.value }))} />
                  </Field>
                  <Btn className="w-full mt-2" busy={busyId === rx.id} onClick={() => sendPrice(rx)}><Send className="w-5 h-5" />إرسال السعر</Btn>
                </div>
              ) : null
            ) : (
              <div className="mt-3 pt-3 border-t border-black/5">
                <div className="flex justify-between font-extrabold text-[18px] text-primary"><span>السعر اللي اتبعت</span><span>{egp(rx.price)}</span></div>
              </div>
            )}

            {rx.status === 'confirmed' && (
              <div className="mt-3">
                <p className="rounded-2xl bg-primary/5 text-primary p-3 text-[16px] font-semibold leading-relaxed">
                  العميل وافق على السعر. الطلب اتحول لطلب توصيل — دوّر عليه في تبويب «الطلبات» واقبله عشان يروح للكباتن.
                </p>
                <Btn variant="soft" className="w-full mt-2" busy={busyId === rx.id} onClick={() => dispatch(rx)}>
                  <Send className="w-5 h-5" />إرسال للكباتن دلوقتي
                </Btn>
              </div>
            )}
            {rx.status === 'rejected' && (
              <p className="mt-3 rounded-2xl bg-red-50 text-red-800 p-3 text-[16px] font-bold leading-relaxed">
                إشعار: العميل رفض السعر والطلب اتلغى.
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── الحجوزات (عيادات / خدمات / سياحة وفنادق) ──
function ShopBookings({ uid }) {
  const { data, loading } = useLiveShared('bookings', { filters: { owner_id: uid }, order: '-createdAt', limit: 200 })
  const [busyId, setBusyId] = useState('')
  if (loading) return <PageLoader />
  if (!data.length) return <Empty icon={CalendarClock} title="لسه مفيش حجوزات" text="طلبات الحجز هتظهر هنا، وانت اللي بتأكدها بالمكالمة" />

  const setStatus = async (b, to) => {
    setBusyId(b.id)
    try {
      await db.updateShared('bookings', b.id, { status: to })
      toast('تم تحديث حالة الحجز ✓')
    } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }

  const fresh = data.filter((b) => b.status === 'new')
  const rest = data.filter((b) => b.status !== 'new')

  const Card = ({ b }) => (
    <div className={`card p-4 ${b.status === 'new' ? 'ring-2 ring-primary' : ''}`}>
      <div className="flex justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-[18px]">{b.customer_name}</p>
          <p className="text-stone-500 text-[16px]">#{b.order_no} · {fmtDate(b.createdAt)}</p>
        </div>
        <span className={`shrink-0 h-fit text-[13px] font-bold rounded-full px-3 py-1 ${b.status === 'rejected' ? 'bg-red-50 text-red-700' : b.status === 'new' ? 'bg-amber-50 text-amber-800' : 'bg-primary text-white'}`}>{BOOKING_LABEL[b.status] || b.status}</span>
      </div>
      <div className="mt-2 text-[16px] space-y-1">
        {b.customer_phone && (
          <a href={`tel:${b.customer_phone}`} className="min-h-[44px] rounded-xl bg-secondary text-primary font-bold inline-flex items-center gap-2 px-3" dir="ltr">
            <Phone className="w-4 h-4" />{b.customer_phone}
          </a>
        )}
        {b.preferred_day && <p>اليوم المطلوب: <b>{dateOnly(b.preferred_day)}</b></p>}
        {b.reason && <p className="break-words">سبب الزيارة: {b.reason}</p>}
      </div>
      <p className="text-stone-500 text-[15px] mt-2">اتصل بالعميل لتأكيد الميعاد، وبعد المكالمة حدّث الحالة.</p>
      <div className="flex flex-wrap gap-2 mt-2">
        {BOOKING_ACTIONS.filter((a) => a.to !== b.status).map((a) => (
          <Btn key={a.to} variant={a.to === 'rejected' ? 'danger' : a.to === 'booked' ? 'primary' : 'soft'} className="!min-h-[44px] text-[15px]" busy={busyId === b.id} onClick={() => setStatus(b, a.to)}>
            {a.label}
          </Btn>
        ))}
      </div>
    </div>
  )

  return (
    <div>
      {fresh.length > 0 && (
        <section className="mb-6">
          <h2 className="font-display font-extrabold text-[20px] text-primary mb-3">حجوزات جديدة ({fresh.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{fresh.map((b) => <Card key={b.id} b={b} />)}</div>
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h2 className="font-display font-extrabold text-[20px] text-primary mb-3">حجوزات سابقة ({rest.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{rest.map((b) => <Card key={b.id} b={b} />)}</div>
        </section>
      )}
    </div>
  )
}

function StoreTab({ store }) {
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const save = async (d) => {
    setSaving(true)
    try { await db.updateShared('stores', store.id, d); toast('تم حفظ بيانات المتجر ✓') } catch (e) { toast(errText(e)) } finally { setSaving(false) }
  }
  return (
    <>
      <div className="card p-4 mb-5 space-y-1">
        {store.phone && <p className="flex items-center gap-2"><Phone className="w-4 h-4 text-primary" /><span dir="ltr">{store.phone}</span></p>}
        {store.address && <p className="flex gap-2"><MapPin className="w-4 h-4 text-primary mt-1 shrink-0" /><span className="break-words">{store.address}</span></p>}
      </div>
      <StoreForm key={store.id} initial={store} onSave={save} saving={saving} submitText="حفظ التعديلات" />
      <div className="mt-6"><SoundToggle /></div>
      <Btn variant="soft" className="w-full mt-6" onClick={() => team.logout()}><LogOut className="w-5 h-5" />تسجيل الخروج</Btn>
      <button onClick={() => navigate('/merchant/policies')} className="w-full min-h-[44px] mt-4 inline-flex items-center justify-center gap-1.5 text-primary font-bold underline underline-offset-4"><FileText className="w-4 h-4" />سياسات التاجر</button>
      <button onClick={() => navigate('/merchant/privacy')} className="w-full min-h-[44px] mt-1 inline-flex items-center justify-center gap-1.5 text-primary font-bold underline underline-offset-4"><ShieldCheck className="w-4 h-4" />سياسة الخصوصية</button>
    </>
  )
}

// ── كباتن المتجر: إضافة / تعديل / حذف ──
function StoreCaptains({ store, uid }) {
  const { data, loading } = useLiveShared('store_captains', { filters: { store_id: store.id }, order: 'name' })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({})
  const [errs, setErrs] = useState({})
  const [gid, setGid] = useState('')
  const [gidErr, setGidErr] = useState(false)
  const [reqBusy, setReqBusy] = useState('')
  const { data: requests } = useLiveShared('captain_requests', { filters: { store_id: store.id, status: 'pending' }, order: '-createdAt' })

  // مجموعة كباتن المتجر (صاحب المتجر هو مالكها) — منها بيتعمل لينك التسجيل
  useEffect(() => {
    let alive = true
    crewGroupFor(store).then((g) => alive && setGid(g)).catch(() => alive && setGidErr(true))
    return () => { alive = false }
  }, [store.id])
  const link = gid ? captainLinkFor(store.id, gid) : ''
  const inviteText = `انضم ككابتن توصيل لـ ${store.name}. افتح اللينك وسجّل برقم موبايلك: ${link}`
  const copyLink = async () => { try { await navigator.clipboard.writeText(link); toast('اتنسخ اللينك ✓') } catch { toast('انسخ اللينك بإيدك') } }
  const waNumber = (p) => { const d = normalizePhone(p); return d.startsWith('0') ? '20' + d.slice(1) : d }
  const reqId = (userId) => `${store.id}:${userId}`

  const approve = async (r) => {
    setReqBusy(r.id)
    try {
      const g = r.crew_gid || gid
      await social.inviteToGroup(g, r.user_id).catch((e) => { if (!/ALREADY|MEMBER|EXIST/i.test(`${e?.code || ''} ${e?.message || ''}`)) throw e })
      await social.setRole(g, r.user_id, 'captain')
      const existing = (data || []).find((c) => c.user_id === r.user_id || (c.phone && c.phone === r.phone))
      const row = {
        name: existing?.name || r.name, phone: r.phone, photo: existing?.photo || r.photo || '', vehicle: existing?.vehicle || r.vehicle || 'motorcycle',
        is_active: true, store_id: store.id, store_name: store.name, owner_id: uid, user_id: r.user_id, crew_gid: g,
      }
      if (existing) await db.updateShared('store_captains', existing.id, row)
      else {
        const gids = await getGids()
        await db.insertShared('store_captains', { ...row, suspended: false }, undefined, { groupId: gids.users, visibleTo: 'user:' + uid, writableBy: 'user:' + uid })
      }
      await db.updateShared('captain_requests', r.id, { status: 'accepted' })
      toast(`تم قبول ${r.name} ككابتن ✓`)
    } catch (e) { toast(errText(e)) } finally { setReqBusy('') }
  }
  const reject = async (r) => {
    setReqBusy(r.id)
    try { await db.updateShared('captain_requests', r.id, { status: 'rejected' }); toast('اترفض الطلب') }
    catch (e) { toast(errText(e)) } finally { setReqBusy('') }
  }

  const startNew = () => {
    setEditing(null)
    setForm({ name: '', phone: '', photo: '', vehicle: 'motorcycle', is_active: true })
    setErrs({}); setOpen(true)
  }
  const startEdit = (c) => {
    setEditing(c)
    setForm({ name: c.name || '', phone: c.phone || '', photo: c.photo || '', vehicle: c.vehicle || 'motorcycle', is_active: c.is_active !== false })
    setErrs({}); setOpen(true)
  }
  const save = async () => {
    const e = {}
    if ((form.name || '').trim().length < 2) e.name = 'اكتب اسم الكابتن'
    const pErr = phoneError(form.phone)
    if (pErr) e.phone = pErr
    setErrs(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const gids = await getGids()
      const row = {
        name: (form.name || '').trim(),
        phone: normalizePhone(form.phone),
        photo: form.photo || '',
        vehicle: form.vehicle || 'motorcycle',
        store_id: store.id,
        store_name: store.name,
        owner_id: uid,
      }
      if (editing?.id) await db.updateShared('store_captains', editing.id, row)
      else if ((data || []).some((c) => c.phone === row.phone)) { setErrs({ phone: 'الرقم ده مضاف قبل كده في كباتنك' }); return }
      else await db.insertShared('store_captains', { ...row, is_active: true, suspended: false }, undefined,
        { groupId: gids.users, visibleTo: 'user:' + uid, writableBy: 'user:' + uid })
      toast('تم حفظ الكابتن ✓')
      setOpen(false)
    } catch (e2) { toast(errText(e2)) } finally { setBusy(false) }
  }
  // حذف: الكابتن بيخرج من كباتن المتجر ومبيشوفش طلباته تاني
  const remove = async () => {
    setBusy(true)
    try {
      const c = del
      if (c.crew_gid && c.user_id) {
        await social.setRole(c.crew_gid, c.user_id, 'removed')
        await db.updateShared('captain_requests', reqId(c.user_id), { status: 'removed' }).catch(() => {})
      }
      await db.deleteShared('store_captains', c.id)
      setDel(null); toast('اتحذف الكابتن')
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  // إيقاف / تشغيل: الموقوف مبيشوفش طلبات المتجر لحد ما يتشغل تاني
  const toggle = async (c) => {
    const next = c.is_active === false
    setBusy(true)
    try {
      if (c.crew_gid && c.user_id) {
        await social.setRole(c.crew_gid, c.user_id, next ? 'captain' : 'paused')
        await db.updateShared('captain_requests', reqId(c.user_id), { status: next ? 'accepted' : 'suspended' }).catch(() => {})
      }
      await db.updateShared('store_captains', c.id, { is_active: next })
      toast(next ? 'تم تشغيل الكابتن ✓' : 'تم إيقاف الكابتن')
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  if (loading) return <PageLoader />

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="font-display font-extrabold text-[21px] text-primary">كباتن المتجر</h2>
          <p className="text-stone-500 text-[15px]">انت اللي بتضيف كباتنك وتوافق عليهم وتوقفهم.</p>
        </div>
        <Btn onClick={startNew} className="shrink-0"><Plus className="w-5 h-5" />إضافة</Btn>
      </div>

      {/* لينك تسجيل خاص بالمتجر ده بس */}
      <div className="card p-4 mb-4">
        <p className="font-bold text-[17px]">لينك تسجيل كباتن متجرك</p>
        <p className="text-stone-500 text-[15px] leading-relaxed">ابعته للكابتن. بيسجل برقمه وكلمة سر، وطلبه بيوصلك هنا توافق عليه من غير الإدارة.</p>
        {link ? (
          <>
            <div className="mt-2 rounded-xl bg-white px-3 py-2.5 font-mono text-[13px] truncate" dir="ltr">{link}</div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <Btn variant="soft" className="!min-h-[44px]" onClick={copyLink}><Copy className="w-4 h-4" />نسخ اللينك</Btn>
              <Btn variant="soft" className="!min-h-[44px]" onClick={() => share.whatsapp('', inviteText)}><Share2 className="w-4 h-4" />ابعته واتساب</Btn>
            </div>
          </>
        ) : gidErr ? (
          <p className="mt-2 text-red-700 font-bold text-[15px]">مقدرناش نجهّز اللينك دلوقتي، افتح التبويب تاني.</p>
        ) : <p className="mt-2 text-stone-500 text-[15px]">بنجهّز اللينك…</p>}
      </div>

      {(requests || []).length > 0 && (
        <div className="mb-5">
          <p className="font-display font-extrabold text-[19px] text-primary mb-2">طلبات انضمام جديدة ({requests.length})</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {requests.map((r) => (
              <div key={r.id} className="card p-4 ring-2 ring-amber-300">
                <div className="flex items-center gap-3">
                  <Img src={r.photo} label={r.name} className="w-14 h-14 rounded-2xl shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[17px] truncate">{r.name}</p>
                    <a href={`tel:${r.phone}`} className="text-stone-500 text-[15px] inline-flex items-center gap-1" dir="ltr"><Phone className="w-3.5 h-3.5" />{r.phone}</a>
                    <p className="text-stone-500 text-[15px]">{vehicleLabel(r.vehicle)} · {fmtDate(r.createdAt)}</p>
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <Btn className="flex-1 !min-h-[44px]" busy={reqBusy === r.id} onClick={() => approve(r)}><UserCheck className="w-4 h-4" />موافقة</Btn>
                  <Btn variant="danger" className="flex-1 !min-h-[44px]" disabled={reqBusy === r.id} onClick={() => reject(r)}>رفض</Btn>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(data || []).length === 0 ? (
        <Empty icon={Bike} title="لسه مفيش كباتن" text="ضيف كابتن المتجر باسمه ورقمه ووسيلة التوصيل، وبعدها تقدر تبعت الطلبات له بالذات أو لكل كباتنك." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.map((c) => (
            <div key={c.id} className={`card p-4 flex items-center gap-3 ${c.is_active === false || c.suspended ? 'opacity-60' : ''}`}>
              <Img src={c.photo} label={c.name} emoji="🏍️" className="w-14 h-14 rounded-2xl shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-[17px] truncate">{c.name}</p>
                <a href={`tel:${c.phone}`} className="text-stone-500 text-[15px] inline-flex items-center gap-1" dir="ltr"><Phone className="w-3.5 h-3.5" />{c.phone}</a>
                <p className="text-stone-500 text-[15px]">{vehicleLabel(c.vehicle)}</p>
                {c.suspended && <p className="text-red-700 text-[14px] font-bold">موقوف من الإدارة</p>}
                {!c.user_id && link && (
                  <button onClick={() => share.whatsapp(waNumber(c.phone), inviteText)} className="mt-1 min-h-[36px] text-primary font-bold text-[14px] underline underline-offset-4 inline-flex items-center gap-1">
                    <Share2 className="w-3.5 h-3.5" />لسه مسجلش — ابعتله اللينك
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button disabled={busy} onClick={() => toggle(c)} className={`min-h-[40px] px-2.5 rounded-full text-[13px] font-bold ${c.is_active === false ? 'bg-stone-200 text-stone-700' : 'bg-primary text-white'}`}>
                  {c.is_active === false ? 'متوقف' : 'شغال'}
                </button>
                <button onClick={() => startEdit(c)} className="w-10 h-10 rounded-xl bg-white flex items-center justify-center" aria-label="تعديل"><Pencil className="w-4 h-4 text-primary" /></button>
                <button onClick={() => setDel(c)} className="w-10 h-10 rounded-xl bg-white flex items-center justify-center" aria-label="حذف"><Trash2 className="w-4 h-4 text-red-600" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-secondary p-4 mt-4 flex gap-2.5">
        <UserRound className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <p className="text-[15px] leading-relaxed text-stone-700">
          لو ضفت كابتن بإيدك، ابعتله لينك التسجيل يسجل بنفس الرقم، وبعدها وافق على طلبه هنا. الكابتن الموقوف أو المحذوف مبيشوفش طلبات متجرك.
        </p>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title={editing ? 'تعديل كابتن' : 'إضافة كابتن'}>
        <div className="space-y-3">
          <Field label="الاسم">
            <input className={`field ${errs.name ? '!border-red-500 ring-2 ring-red-200' : ''}`} value={form.name || ''} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setErrs((p) => ({ ...p, name: '' })) }} />
            {errs.name && <p className="text-red-600 text-[15px] font-semibold mt-1">{errs.name}</p>}
          </Field>
          <Field label="رقم الموبايل">
            <input className={`field ${errs.phone ? '!border-red-500 ring-2 ring-red-200' : ''}`} value={form.phone || ''} dir="ltr" inputMode="numeric" placeholder="01xxxxxxxxx"
              onChange={(e) => { setForm((f) => ({ ...f, phone: e.target.value })); setErrs((p) => ({ ...p, phone: '' })) }} />
            {errs.phone && <p className="text-red-600 text-[15px] font-semibold mt-1">{errs.phone}</p>}
          </Field>
          <div>
            <span className="block font-bold text-[16px] mb-1.5 text-stone-800">وسيلة التوصيل</span>
            <div className="grid grid-cols-3 gap-2">
              {VEHICLES.map((v) => (
                <button key={v.id} type="button" onClick={() => setForm((f) => ({ ...f, vehicle: v.id }))}
                  className={`min-h-[46px] rounded-2xl font-bold text-[15px] transition ${form.vehicle === v.id ? 'bg-primary text-white' : 'bg-white border border-black/10 text-stone-700'}`}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>
          <ImageUpload label="صورة الكابتن (اختياري)" value={form.photo || ''} onChange={(url) => setForm((f) => ({ ...f, photo: url }))} />
          <Btn className="w-full" busy={busy} onClick={save}>حفظ</Btn>
        </div>
      </Sheet>

      <Confirm open={!!del} title="حذف الكابتن؟" text="الكابتن هيتشال من متجرك ومش هيظهر في اختياراتك. الطلبات القديمة مش بتتأثر." confirmText="حذف" danger
        busy={busy} onClose={() => setDel(null)} onConfirm={remove} />
    </div>
  )
}
