import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bike, ListChecks, LogOut, Phone, MapPin, Store, Navigation, ArrowRight, Hourglass, ShieldCheck, Star, Check, Layers, Search } from 'lucide-react'
import { useNotificationHub, BellButton, RatingSheet, useMyRating, RatingBadge } from '../../components/Notifications'
import { sendNotes, NOTE, isRated } from '../../notify'
import { db } from '../../lib/db'
import { team } from '../../lib/team'
import { social } from '../../lib/social'
import { useLiveShared } from '../../lib/useLive'
import RoleGate from '../../components/RoleGate'
import CaptainJoin, { submitCrewRequest, savedCrewProfile } from '../../components/CaptainJoin'
import MapView from '../../components/MapView'
import { Btn, Empty, PageLoader, toast, SearchBox } from '../../components/ui'
import { egp, fmtDate, getGids, errText, jobLabel, useBrand, normalizePhone, readCrewLink, unitMatches } from '../../shared'

export default function CaptainApp() {
  const brand = useBrand()
  return (
    <RoleGate appName={`${brand.name} - الكابتن`} subtitle="تطبيق كباتن التوصيل" role="captain" roleLabel="كابتن" extra={<CaptainJoin />}>
      {(me) => <CaptainGate me={me} />}
    </RoleGate>
  )
}

// الكابتن بيشوف الطلبات لو الإدارة فعّلته، أو لو صاحب متجر وافق عليه ككابتن خاص.
function CaptainGate({ me }) {
  const uid = me.user.id
  const [ok, setOk] = useState(null)
  const [link] = useState(() => readCrewLink())
  const { data: reqs, loading } = useLiveShared('captain_requests', { filters: { user_id: uid } })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    getGids().then((g) => social.getMyPowers(g.team)).then((p) => alive && setOk(Array.isArray(p) && p.includes('read'))).catch(() => alive && setOk(false))
    return () => { alive = false }
  }, [])
  if (ok === null || loading) return <PageLoader />
  const mine = (reqs || []).filter((r) => r.store_id)
  if (ok || mine.some((r) => r.status === 'accepted')) return <CaptainHome me={me} />

  const forLink = link ? mine.find((r) => r.store_id === link.store) : null
  const join = async () => {
    setBusy(true)
    try {
      const p = savedCrewProfile()
      await submitCrewRequest(link, { uid, name: me.member?.displayName || '', phone: me.member?.handle || '', vehicle: p.vehicle, photo: p.photo })
      toast('طلبك وصل لصاحب المتجر ✓')
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  let title = 'حسابك مستني التفعيل'
  let text = 'افتح لينك التسجيل اللي صاحب المتجر بعتهولك عشان تنضم لكباتن متجره.'
  let action = null
  const r = forLink || mine[0]
  if (link && !forLink) {
    title = 'انضم لكباتن المتجر'
    text = 'ابعت طلب انضمام لصاحب المتجر، وأول ما يوافق هتشوف طلباته هنا.'
    action = <Btn className="w-full mt-5" busy={busy} onClick={join}><Store className="w-5 h-5" />إرسال طلب الانضمام</Btn>
  } else if (r?.status === 'pending') {
    title = 'طلبك عند صاحب المتجر'
    text = `مستني موافقة ${r.store_name || 'المتجر'}. أول ما يوافق الطلبات هتظهرلك هنا على طول.`
  } else if (r?.status === 'suspended') {
    title = 'حسابك موقوف من المتجر'
    text = `${r.store_name || 'صاحب المتجر'} وقّف حسابك مؤقتًا. تواصل مع صاحب المتجر.`
  } else if (r?.status === 'rejected' || r?.status === 'removed') {
    title = 'مبقتش كابتن في المتجر ده'
    text = `${r.store_name || 'صاحب المتجر'} موافقش أو شالك من كباتنه. تواصل مع صاحب المتجر.`
  }
  return (
    <div className="h-full flex items-center justify-center p-6 text-center">
      <div className="max-w-sm w-full">
        <Hourglass className="w-14 h-14 text-primary mx-auto" />
        <p className="font-display font-extrabold text-[22px] text-primary mt-3">{title}</p>
        <p className="text-stone-500 mt-2 leading-relaxed">{text}</p>
        {action}
        <Btn variant="soft" className="w-full mt-3" onClick={() => team.logout()}><LogOut className="w-5 h-5" />تسجيل الخروج</Btn>
      </div>
    </div>
  )
}

// التوصيلة: طلب عادي = متجر واحد، طلب مجمع = كل أجزاءه (كل متجر جزء) في توصيلة واحدة
function toUnits(jobs) {
  const map = new Map()
  for (const j of jobs) {
    const k = j.bundle_id || j.id
    if (!map.has(k)) map.set(k, { id: k, jobs: [], bundle: !!j.bundle_id })
    map.get(k).jobs.push(j)
  }
  return [...map.values()].map((u) => {
    u.jobs.sort((a, b) => (Number(a.bundle_part) || 0) - (Number(b.bundle_part) || 0))
    const f = u.jobs[0]
    return {
      ...u, first: f,
      order_no: f.bundle_no || f.order_no,
      size: u.bundle ? Math.max(Number(f.bundle_size) || 0, u.jobs.length) : 1,
      holder: u.jobs.find((j) => j.captain_id)?.captain_id || null,
      total: u.jobs.reduce((s, j) => s + (Number(j.total) || 0), 0),
      createdAt: u.jobs.reduce((m, j) => (j.createdAt > m ? j.createdAt : m), f.createdAt),
    }
  })
}

function CaptainHome({ me }) {
  const uid = me.user.id
  const { data, loading } = useLiveShared('jobs', { order: '-createdAt', limit: 300 })
  const [tab, setTab] = useState('ready')
  const [openId, setOpenId] = useState(null)
  const [q, setQ] = useState('')
  const brand = useBrand()

  // الكابتن بيشوف الطلبات المتاحة له: المفتوحة للكل، أو اللي متبعتة له بالذات
  const myPhone = normalizePhone(me.member?.handle || '')
  const forMe = (j) => !(j.target_phones || []).length || (j.target_phones || []).includes(myPhone)
  const units = toUnits(data.filter((j) => j.status !== 'canceled'))
  // أول ما كابتن يقبل، الطلب بيختفي من عند الباقي
  const ready = units.filter((u) => !u.holder && u.jobs.some((j) => j.status === 'ready' && forMe(j)))
  const mine = units.filter((u) => u.jobs.some((j) => j.captain_id === uid && j.status !== 'delivered'))
  const history = units.filter((u) => u.holder === uid && u.jobs.filter((j) => j.captain_id === uid).every((j) => j.status === 'delivered'))
  const open = units.find((u) => u.id === openId)
  const navigate = useNavigate()
  const rating = useMyRating(uid)
  const [rateJob, setRateJob] = useState(null)
  const [, bump] = useState(0)

  // إشعارات الكابتن: أي طلب المتجر استلمه وبيجهزه
  const feed = ready.map((u) => ({
    id: 'job:' + u.id, unitId: u.id, title: NOTE.preparingStaff,
    body: `طلب #${u.order_no} · ${u.jobs.map((j) => j.store_name).join(' + ')} · الحالة: جاري التجهيز`, createdAt: u.createdAt,
  }))
  const hub = useNotificationHub({ items: feed, ready: !loading, seenKey: 'captain:' + uid, onOpenItem: (i) => i.unitId && setOpenId(i.unitId) })

  if (open) {
    return (
      <>
        <UnitDetail unit={open} uid={uid} phone={me.member?.handle} onBack={() => setOpenId(null)} onDelivered={(j) => setRateJob(j)} />
        {hub.ui}
        <RatingSheet open={!!rateJob} onClose={() => setRateJob(null)} side="captain" order={rateJob} fromId={uid} toId={rateJob?.customer_id} />
      </>
    )
  }

  // البحث: رقم الطلب أو اسم المتجر أو العميل
  const shown = tab === 'ready' ? ready : tab === 'mine' ? mine : history
  const list = q.trim() ? shown.filter((u) => unitMatches(u, q)) : shown
  const tabs = [
    { id: 'ready', label: 'طلبات متاحة للتوصيل', n: ready.length },
    { id: 'mine', label: 'طلباتي', n: mine.length },
    { id: 'history', label: 'تم توصيلها', n: history.length },
  ]

  return (
    <div className="h-full flex flex-col">
      <div className="bg-primary text-white shrink-0">
        <div className="max-w-4xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display font-extrabold text-[22px]">أهلاً {me.member?.displayName || 'كابتن'}</p>
              <p className="text-white/70 text-[16px]">{brand.name} · الكباتن</p>
              <div className="mt-1"><RatingBadge avg={rating.avg} count={rating.count} tone="onPrimary" /></div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <BellButton unread={hub.unread} onClick={hub.openSheet} tone="onPrimary" />
              <button onClick={() => navigate('/captain/privacy')} className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center" aria-label="سياسة الخصوصية" title="سياسة الخصوصية"><ShieldCheck className="w-5 h-5" /></button>
              <button onClick={() => team.logout()} className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 flex items-center gap-1.5 font-bold"><LogOut className="w-4 h-4" />خروج</button>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            {tabs.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} className={`flex-1 min-h-[46px] rounded-2xl font-bold text-[16px] transition ${tab === t.id ? 'bg-white text-primary' : 'bg-white/10 hover:bg-white/20'}`}>
                {t.label} {t.n > 0 && `(${t.n})`}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 md:px-8 py-5 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)]">
          <SearchBox value={q} onChange={setQ} placeholder="ابحث برقم الطلب أو اسم المتجر أو العميل" className="mb-4" />
          {loading ? <PageLoader /> : list.length === 0 ? (
            <Empty icon={q.trim() ? Search : tab === 'ready' ? Bike : ListChecks} title={q.trim() ? 'مفيش نتائج' : tab === 'ready' ? 'مفيش طلبات متاحة دلوقتي' : 'مفيش طلبات هنا'} text={q.trim() ? 'جرّب رقم الطلب أو اسم المتجر أو اسم العميل' : tab === 'ready' ? 'أول ما متجر يستلم طلب هيظهر هنا' : ''} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {list.map((u) => {
                const stJob = u.jobs.find((j) => j.captain_id === uid) || u.first
                const allReady = u.jobs.every((j) => j.prep_stage === 'ready')
                return (
                  <div key={u.id} className="card p-4 hover:-translate-y-0.5 transition">
                    <button onClick={() => setOpenId(u.id)} className="w-full text-right">
                      <div className="flex justify-between gap-2">
                        <p className="font-bold text-[18px]">طلب #{u.order_no}</p>
                        <span className="text-[13px] font-bold rounded-full px-3 py-1 bg-white text-primary h-fit">{u.jobs.length > 1 && ['ready', 'accepted'].includes(stJob.status) ? (allReady ? 'كل المتاجر جاهزة' : 'المتاجر بتجهز') : jobLabel(stJob)}</span>
                      </div>
                      {u.bundle && <p className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-bold rounded-full px-3 py-1 bg-amber-50 text-amber-900"><Layers className="w-4 h-4" />طلب مجمع · {u.size} متاجر</p>}
                      {u.jobs.map((j) => <p key={j.id} className="mt-2 flex gap-2"><Store className="w-5 h-5 text-primary shrink-0" /><span className="break-words">{j.store_name}</span></p>)}
                      <p className="mt-1 flex gap-2"><MapPin className="w-5 h-5 text-primary shrink-0" /><span className="break-words">{u.first.district_name}{u.first.zone_name ? ` — ${u.first.zone_name}` : ''}</span></p>
                      <div className="flex justify-between mt-2 pt-2 border-t border-black/5">
                        <span className="text-stone-500 text-[16px]">{fmtDate(u.createdAt)}</span>
                        <span className="font-bold text-primary">التحصيل: {egp(u.total)}</span>
                      </div>
                    </button>
                    {tab === 'history' && u.first.customer_id && !isRated(`${u.first.order_id || u.first.id}:captain`) && (
                      <Btn variant="soft" className="w-full mt-3 !min-h-[44px]" onClick={() => setRateJob(u.first)}><Star className="w-5 h-5" />قيّم العميل</Btn>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
      {hub.ui}
      <RatingSheet open={!!rateJob} onClose={() => { setRateJob(null); bump((n) => n + 1) }} side="captain" order={rateJob} fromId={uid} toId={rateJob?.customer_id} />
    </div>
  )
}

// إشعارات كل خطوة من خطوات الكابتن (العميل بيوصله إشعار واحد للطلب كله)
function notesFor(to, job, { customer = true } = {}) {
  const c = (title, status, kind) => (customer ? [{ role: 'customer', userId: job.customer_id, title, status, kind }] : [])
  if (to === 'picked_up') return [
    ...c(NOTE.pickedUp, 'الكابتن في الطريق', 'picked_up'),
    { role: 'merchant', userId: job.store_owner_id, title: NOTE.pickedUp, status: 'الكابتن في الطريق', kind: 'picked_up' },
    ...(customer ? [{ role: 'admin', title: NOTE.pickedUp, status: 'الكابتن في الطريق', kind: 'picked_up' }] : []),
  ]
  if (to === 'arrived') return c(NOTE.arrived, 'الكابتن وصل', 'arrived')
  if (to === 'delivered') return c(NOTE.confirmAsk, 'مستني تأكيد الاستلام', 'delivered')
  return []
}
const withNo = (j) => ({ ...j, order_no: j.bundle_no || j.order_no })

function UnitDetail({ unit, uid, phone, onBack, onDelivered }) {
  const [busy, setBusy] = useState('')
  const jobs = unit.jobs
  const first = unit.first
  const myJobs = jobs.filter((j) => j.captain_id === uid)
  const mine = myJobs.length > 0
  const waitingJoin = mine ? jobs.filter((j) => j.status === 'ready' && !j.captain_id) : []
  const missing = unit.bundle ? Math.max(0, unit.size - jobs.length) : 0

  const run = async (key, fn) => {
    setBusy(key)
    try { await fn() } catch (e) {
      toast(e?.code === 'EXPECT_FAILED' ? 'كابتن تاني أخد الطلب ده، أو الطلب اتغير' : errText(e))
    } finally { setBusy('') }
  }
  const claim = (list) => run('take', async () => {
    await db.batch(list.map((j) => ({ action: 'updateShared', collection: 'jobs', id: j.id, data: { status: 'accepted', captain_id: uid }, expect: { status: 'ready' } })))
    if (phone) await db.batch(list.map((j) => ({ action: 'updateShared', collection: 'jobs', id: j.id, data: { captain_phone: phone } }))).catch(() => {})
    toast('الطلب بقى بتاعك ✓')
  })
  // الكابتن يرفض ← الطلب يرجع لقايمة الطلبات المتاحة
  const drop = () => run('drop', async () => {
    const list = myJobs.filter((j) => ['accepted', 'picked_up'].includes(j.status))
    await db.batch(list.map((j) => ({ action: 'updateShared', collection: 'jobs', id: j.id, data: { status: 'ready', captain_id: null }, expect: { status: j.status } })))
    toast('الطلب رجع لقايمة الطلبات المتاحة')
    onBack?.()
  })
  // استلام من متجر معيّن
  const pickup = (j) => run('p' + j.id, async () => {
    await db.updateShared('jobs', j.id, { status: 'picked_up' }, { expect: { status: 'accepted' } })
    const firstPick = !myJobs.some((x) => x.id !== j.id && ['picked_up', 'on_the_way', 'arrived'].includes(x.status))
    sendNotes(withNo(j), uid, notesFor('picked_up', j, { customer: firstPick }))
  })
  // خطوة للطلب كله: وصلت ← تم التوصيل
  const stepAll = (from, to) => run(to, async () => {
    const list = myJobs.filter((j) => from.includes(j.status))
    if (!list.length) return
    await db.batch(list.map((j) => ({ action: 'updateShared', collection: 'jobs', id: j.id, data: { status: to }, expect: { status: j.status } })))
    sendNotes(withNo(list[0]), uid, notesFor(to, list[0]))
    if (to === 'delivered' && first.customer_id) onDelivered?.(first)
  })

  const allPicked = mine && myJobs.every((j) => ['picked_up', 'on_the_way', 'arrived', 'delivered'].includes(j.status))
  const anyAccepted = myJobs.some((j) => j.status === 'accepted')
  const anyMoving = myJobs.some((j) => ['picked_up', 'on_the_way'].includes(j.status))
  const allArrived = mine && myJobs.every((j) => ['arrived', 'delivered'].includes(j.status)) && myJobs.some((j) => j.status === 'arrived')
  const canTake = !unit.holder && jobs.some((j) => j.status === 'ready')
  const showCustomer = mine
  const markers = [
    ...jobs.filter((j) => j.store_lat != null).map((j) => ({ lat: j.store_lat, lng: j.store_lng, popup: 'المتجر: ' + j.store_name })),
    ...(showCustomer && first.lat != null ? [{ lat: first.lat, lng: first.lng, popup: 'العميل' }] : []),
  ]
  const center = showCustomer && first.lat != null ? [first.lat, first.lng] : [first.store_lat, first.store_lng]
  const gmaps = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
  const fees = jobs.reduce((s, j) => s + (Number(j.delivery_fee) || 0), 0)

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-8">
          <div className="flex items-center gap-2">
            <button onClick={onBack} className="w-11 h-11 rounded-full bg-secondary flex items-center justify-center" aria-label="رجوع"><ArrowRight className="w-5 h-5" /></button>
            <div>
              <h1 className="font-display font-extrabold text-[24px] text-primary leading-tight">طلب #{unit.order_no}</h1>
              <p className="text-stone-500 text-[16px]">{unit.bundle ? `طلب مجمع من ${unit.size} متاجر — توصيلة واحدة` : jobLabel(myJobs[0] || first)}</p>
            </div>
          </div>

          {center[0] != null && (
            <div className="mt-4 rounded-3xl overflow-hidden border border-black/5">
              <MapView center={center} zoom={14} markers={markers} style={{ height: '260px', borderRadius: 0 }} />
            </div>
          )}

          {missing > 0 && (
            <p className="mt-4 rounded-2xl bg-amber-50 text-amber-900 p-3 font-semibold text-[15px] leading-relaxed">
              فيه {missing} {missing === 1 ? 'متجر' : 'متاجر'} لسه مااستلمش جزءه. أول ما يستلمه هيظهر هنا وتضمه لتوصيلتك.
            </p>
          )}

          {jobs.map((j, i) => (
            <div key={j.id} className="card p-4 mt-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-stone-500 text-[16px]">{unit.bundle ? `الاستلام ${i + 1} من` : 'الاستلام من'}</p>
                  <p className="font-bold text-[18px] break-words">{j.store_name}</p>
                </div>
                <span className={`shrink-0 text-[13px] font-bold rounded-full px-3 py-1 ${['ready', 'accepted'].includes(j.status) && j.prep_stage === 'ready' ? 'bg-primary text-white' : 'bg-white text-primary'}`}>{jobLabel(j)}</span>
              </div>
              <p className="break-words">{j.store_address}</p>
              {unit.bundle && (
                <div className="mt-2 text-[15px] space-y-0.5">
                  {(j.items || []).map((it) => <div key={it.id} className="flex justify-between gap-2"><span className="break-words min-w-0">{it.qty} × {it.name}</span><span className="shrink-0">{egp(it.price * it.qty)}</span></div>)}
                </div>
              )}
              <div className="flex flex-wrap gap-2 mt-3">
                {j.store_phone && <a href={`tel:${j.store_phone}`} className="min-h-[44px] px-4 rounded-xl bg-white text-primary font-bold flex items-center gap-1.5"><Phone className="w-4 h-4" />اتصال بالمتجر</a>}
                {j.store_lat != null && <a href={gmaps(j.store_lat, j.store_lng)} target="_blank" rel="noreferrer" className="min-h-[44px] px-4 rounded-xl bg-white text-primary font-bold flex items-center gap-1.5"><Navigation className="w-4 h-4" />الاتجاهات</a>}
                {j.captain_id === uid && j.status === 'accepted' && (
                  <Btn className="!min-h-[44px]" busy={busy === 'p' + j.id} onClick={() => pickup(j)}><Check className="w-4 h-4" />استلمت من المتجر</Btn>
                )}
              </div>
            </div>
          ))}

          <div className="card p-4 mt-3">
            <p className="text-stone-500 text-[16px]">التوصيل إلى</p>
            <p className="font-bold text-[18px]">{first.district_name}{first.zone_name ? ` — ${first.zone_name}` : ''}</p>
            {showCustomer ? (
              <>
                <p className="font-bold mt-1">{first.customer_name}</p>
                <p className="break-words">{first.address}</p>
                {first.notes && <p className="text-stone-600 mt-1 break-words">ملاحظات: {first.notes}</p>}
                <div className="flex flex-wrap gap-2 mt-3">
                  {first.customer_phone && <a href={`tel:${first.customer_phone}`} className="min-h-[44px] px-4 rounded-xl bg-primary text-white font-bold flex items-center gap-1.5"><Phone className="w-4 h-4" /><span dir="ltr">{first.customer_phone}</span></a>}
                  {first.lat != null && <a href={gmaps(first.lat, first.lng)} target="_blank" rel="noreferrer" className="min-h-[44px] px-4 rounded-xl bg-white text-primary font-bold flex items-center gap-1.5"><Navigation className="w-4 h-4" />الاتجاهات للعميل</a>}
                </div>
              </>
            ) : <p className="text-stone-500 mt-1">بيانات العميل هتظهر بعد ما تقبل الطلب.</p>}
          </div>

          <div className="card p-4 mt-3 space-y-1">
            {!unit.bundle && (first.items || []).map((i) => <div key={i.id} className="flex justify-between gap-2"><span className="break-words min-w-0">{i.qty} × {i.name}</span><span className="shrink-0">{egp(i.price * i.qty)}</span></div>)}
            <div className={`${unit.bundle ? '' : 'border-t border-black/5 pt-2'} flex justify-between`}><span>التوصيل</span><span>{egp(fees)}</span></div>
            <div className="flex justify-between font-extrabold text-[19px] text-primary"><span>تحصّل من العميل كاش</span><span>{egp(unit.total)}</span></div>
          </div>
        </div>
      </div>

      {(canTake || waitingJoin.length > 0 || (mine && (anyAccepted || anyMoving || allArrived))) && (
        <div className="shrink-0 border-t border-black/5 bg-white px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]">
          <div className="max-w-2xl mx-auto space-y-2">
            {canTake && (
              <Btn className="w-full !min-h-[56px] text-[18px]" busy={busy === 'take'} onClick={() => claim(jobs.filter((j) => j.status === 'ready'))}>قبول الطلب</Btn>
            )}
            {waitingJoin.length > 0 && (
              <Btn className="w-full !min-h-[52px]" busy={busy === 'take'} onClick={() => claim(waitingJoin)}>ضم {waitingJoin.map((j) => j.store_name).join(' + ')} لتوصيلتك</Btn>
            )}
            {mine && (anyAccepted || anyMoving || allArrived) && (
              <div className="flex gap-2">
                {allArrived ? (
                  <Btn className="flex-1 !min-h-[56px] text-[18px]" busy={busy === 'delivered'} onClick={() => stepAll(['arrived'], 'delivered')}>تم التوصيل</Btn>
                ) : (
                  <Btn className="flex-1 !min-h-[56px] text-[18px]" busy={busy === 'arrived'} disabled={!allPicked} onClick={() => stepAll(['picked_up', 'on_the_way'], 'arrived')}>
                    {allPicked ? 'وصلت عند العميل' : unit.bundle ? 'استلم من كل المتاجر الأول' : 'استلم من المتجر الأول'}
                  </Btn>
                )}
                {(anyAccepted || anyMoving) && (
                  <Btn variant="danger" className="shrink-0 !min-h-[56px] !px-4" disabled={!!busy} onClick={drop}>رفض</Btn>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
