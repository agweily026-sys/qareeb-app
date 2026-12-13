import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ReceiptText, ChevronLeft, Pill, FileImage, Check, X, CalendarClock, Phone, Search } from 'lucide-react'
import { db } from '../../lib/db'
import { team } from '../../lib/team'
import { useLiveShared } from '../../lib/useLive'
import { Btn, Empty, PageLoader, Confirm, Img, toast, SearchBox } from '../../components/ui'
import { openCustomerLogin } from '../../components/CustomerLogin'
import {
  PAGE, egp, fmtDate, useMe, ORDER_LABEL, USER_ROLES, BOOKING_LABEL, groupOrders, orderStatusLabel,
  getGids, errText, fixedDeliveryFee, deliveryFeeFor, deliveryType, deliveryLabel, dateOnly,
  brandName, unitMatches, unitStatusLabel,
} from '../../shared'
import { maps } from '../../lib/maps'
import { sendNotes, NOTE } from '../../notify'

// رسوم توصيل طلب الصيدلية: ثابت / مسافة / منطقة
function rxFee(store, rx, zones) {
  if (!store) return 0
  if (deliveryType(store) === 'zone' && rx?.zone_id) {
    const z = zones.find((x) => x.id === rx.zone_id)
    if (z) return Number(z.delivery_fee) || 0
  }
  const kmVal = rx?.lat != null && store.lat != null && store.lng != null
    ? maps.distance(store.lat, store.lng, rx.lat, rx.lng) / 1000 : null
  return deliveryFeeFor(store, { km: kmVal, zones, addressText: rx?.zone_name || '' })
}

function MyOrders({ uid }) {
  const { data, loading } = useLiveShared('orders', { filters: { customer_id: uid }, order: '-createdAt', limit: 100 })
  const [q, setQ] = useState('')
  if (loading) return <PageLoader />
  if (!data.length) return <Empty icon={ReceiptText} title="لسه معملتش طلبات" text="أول طلب ليك هيظهر هنا"><Link to="/"><Btn>ابدأ التسوق</Btn></Link></Empty>
  const all = groupOrders(data)
  // البحث: رقم الطلب أو اسم المتجر أو الكابتن
  const units = q.trim() ? all.filter((u) => unitMatches(u, q)) : all
  return (
    <>
      <SearchBox value={q} onChange={setQ} placeholder="ابحث برقم الطلب أو اسم المتجر أو الكابتن" className="mt-4" />
      {q.trim() !== '' && units.length === 0 && (
        <Empty icon={Search} title="مفيش نتائج" text="جرّب رقم الطلب أو اسم المتجر أو رقم الكابتن" />
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
      {units.map((u) => {
        const done = u.status === 'completed'
        const bad = u.status === 'rejected' || u.status === 'canceled'
        const label = unitStatusLabel(u)
        const reason = u.status === 'canceled' ? u.parts.find((p) => p.status === 'canceled')?.cancel_reason : ''
        return (
          <Link key={u.id} to={`/orders/${u.id}`} className="card p-4 flex items-center gap-3 hover:-translate-y-0.5 transition">
            <div className="flex-1 min-w-0">
              <p className="font-bold text-[18px] truncate">{u.bundle ? u.parts.map((p) => p.store_name).join(' · ') : u.first.store_name}</p>
              <p className="text-stone-500 text-[16px]">#{u.order_no} · {fmtDate(u.createdAt)}{u.bundle ? ` · ${u.parts.length} متاجر` : ''}</p>
              <div className="flex items-center gap-2 mt-1.5">
                <span className={`text-[16px] font-bold rounded-full px-3 py-1 ${bad ? 'bg-red-50 text-red-700' : done ? 'bg-stone-200 text-stone-700' : 'bg-primary text-white'}`}>{label}</span>
                <span className="font-bold text-primary">{egp(u.total)}</span>
              </div>
              {reason && <p className="text-stone-500 text-[15px] mt-1 break-words">السبب: {reason}</p>}
            </div>
            <ChevronLeft className="w-5 h-5 text-stone-400" />
          </Link>
        )
      })}
      </div>
    </>
  )
}

// ── طلبات الصيدلية: السعر مبيظهرش غير لما الصيدلية تكتبه ──
function MyRx({ uid }) {
  const nav = useNavigate()
  const { data, loading } = useLiveShared('rx_orders', { filters: { customer_id: uid }, order: '-createdAt', limit: 100 })
  const { data: stores } = useLiveShared('stores')
  const { data: zones } = useLiveShared('zones')
  const [busyId, setBusyId] = useState('')
  const [rejecting, setRejecting] = useState(null)
  if (loading) return <PageLoader />
  if (!data.length) return null

  const approve = async (rx) => {
    setBusyId(rx.id)
    try {
      const store = stores.find((s) => s.id === rx.store_id)
      if (!store) throw { say: 'الصيدلية دي مش متاحة دلوقتي' }
      const fee = rxFee(store, rx, zones)
      const subtotal = Number(rx.price) || 0
      const items = [
        ...(rx.items || []).map((n, i) => ({ id: 'rx' + i, name: n, qty: 1, price: 0 })),
        { id: 'quote', name: 'قيمة الطلب من الصيدلية', qty: 1, price: subtotal },
      ]
      const gids = await getGids()
      const cfg = await db.getShared('settings', 'main').catch(() => null)
      const hide = !!cfg?.orders_blocked_all || !!store.orders_blocked
      const row = await db.insertShared('orders', {
        order_no: rx.order_no,
        status: 'new',
        payment: 'cash',
        kind: 'pharmacy',
        rx_id: rx.id,
        customer_id: uid,
        customer_name: rx.customer_name || '',
        customer_phone: rx.customer_phone || '',
        merchant_id: store.owner_id || '',
        store_id: store.id,
        store_name: store.name,
        store_phone: store.phone || '',
        store_address: store.address || '',
        store_lat: store.lat ?? null, store_lng: store.lng ?? null,
        items,
        subtotal,
        delivery_fee: fee,
        total: subtotal + fee,
        governorate_id: store.governorate_id || '',
        zone_id: rx.zone_id || '', zone_name: rx.zone_name || '',
        district_id: rx.district_id || '', district_name: rx.district_name || '',
        address: rx.address || '',
        notes: [rx.notes, (rx.items || []).length ? `أدوية: ${(rx.items || []).join('، ')}` : ''].filter(Boolean).join(' · '),
        prescription: rx.prescription || '',
        lat: rx.lat ?? null, lng: rx.lng ?? null,
        merchant_hidden: hide,
      }, undefined, { groupId: gids.users, visibleTo: hide || !store.owner_id ? 'creator-and-admin' : 'user:' + store.owner_id })
      await db.updateShared('rx_orders', rx.id, { status: 'confirmed' }, { expect: { status: 'new' } })
      sendNotes({ id: row?.id, order_no: rx.order_no, store_name: store.name }, uid, [
        { role: 'admin', title: NOTE.newOrderAdmin, status: 'جديد', kind: 'new' },
        ...(hide || !store.owner_id ? [] : [{ role: 'merchant', userId: store.owner_id, title: NOTE.newOrderMerchant, status: 'جديد', kind: 'new' }]),
      ])
      toast('تم تأكيد الطلب ✓')
      nav(`/orders/${row.id}`)
    } catch (e) {
      toast(errText(e, 'مقدرناش نكمل الطلب، حاول تاني'))
    } finally { setBusyId('') }
  }

  const reject = async () => {
    const rx = rejecting
    setBusyId(rx.id)
    try {
      await db.updateShared('rx_orders', rx.id, { status: 'rejected' }, { expect: { status: 'new' } })
      setRejecting(null)
      toast('اتلغى الطلب، والصيدلية اتشعرت بالرفض')
    } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }

  return (
    <section className="mt-7">
      <h2 className="font-display font-extrabold text-[21px] text-primary mb-3">طلبات الصيدلية ({data.length})</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {data.map((rx) => {
          const waiting = rx.price == null
          const decided = rx.status !== 'new'
          const store = stores.find((s) => s.id === rx.store_id)
          const zone = zones.find((z) => z.id === rx.zone_id)
          const feeNum = rxFee(store, rx, zones)
          return (
            <div key={rx.id} className="card p-4">
              <div className="flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-[18px] flex items-center gap-1.5"><Pill className="w-4 h-4 text-primary shrink-0" />{rx.store_name}</p>
                  <p className="text-stone-500 text-[16px]">#{rx.order_no} · {fmtDate(rx.createdAt)}</p>
                </div>
                <span className={`shrink-0 h-fit text-[13px] font-bold rounded-full px-3 py-1 ${rx.status === 'rejected' ? 'bg-red-50 text-red-700' : rx.status === 'confirmed' ? 'bg-primary text-white' : waiting ? 'bg-amber-50 text-amber-800' : 'bg-primary text-white'}`}>
                  {rx.status === 'rejected' ? 'مرفوض' : rx.status === 'confirmed' ? 'تمت الموافقة' : waiting ? 'مستني السعر' : 'تم إرسال السعر'}
                </span>
              </div>

              {(rx.items || []).length > 0 && (
                <div className="mt-2 text-[16px] space-y-0.5">
                  {(rx.items || []).map((n, i) => <div key={i} className="break-words">• {n}</div>)}
                </div>
              )}
              {rx.prescription && (
                <a href={rx.prescription} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 text-primary font-bold text-[16px]">
                  <FileImage className="w-4 h-4" />صورة الروشتة
                </a>
              )}

              {waiting && !decided && (
                <p className="mt-2 rounded-2xl bg-secondary text-primary p-3 text-[16px] font-semibold leading-relaxed">
                  الطلب وصل للصيدلية وهي بتشوف الروشتة وتحدد السعر. السعر هيظهر هنا أول ما تبعتة.
                </p>
              )}

              {rx.price != null && (
                <div className="mt-2 border-t border-black/5 pt-2 text-[17px]">
                  <div className="flex justify-between"><span>سعر الصيدلية</span><b>{egp(rx.price)}</b></div>
                  <div className="flex justify-between text-stone-500 text-[16px]"><span>رسوم التوصيل</span><span>{feeNum === 0 ? 'مجانًا' : egp(feeNum)}</span></div>
                  <div className="flex justify-between font-extrabold text-primary text-[19px] mt-1"><span>الإجمالي</span><span>{egp(Number(rx.price) + feeNum)}</span></div>
                </div>
              )}

              {!decided && rx.price != null && (
                <div className="flex gap-2 mt-3">
                  <Btn className="flex-1" busy={busyId === rx.id} onClick={() => approve(rx)}>
                    <Check className="w-5 h-5" />موافق - كمل الطلب
                  </Btn>
                  <Btn variant="danger" className="flex-1" disabled={busyId === rx.id} onClick={() => setRejecting(rx)}>
                    <X className="w-5 h-5" />رفض
                  </Btn>
                </div>
              )}
              {rx.status === 'rejected' && <p className="mt-2 text-red-700 font-bold text-[16px]">انت رفضت السعر، والطلب اتلغى.</p>}
              {rx.status === 'confirmed' && <p className="mt-2 text-primary font-bold text-[16px]">تمت موافقتك — الطلب راح للصيدلية عشان تجهزه وتوصله.</p>}
            </div>
          )
        })}
      </div>
      <Confirm open={!!rejecting} title="رفض السعر؟" text="هيتلغي الطلب، والصيدلية هيوصلها إنك رفضت السعر." confirmText="رفض السعر" danger
        busy={!!busyId} onClose={() => setRejecting(null)} onConfirm={reject} />
    </section>
  )
}

// ── حجوزات المواعيد (عيادات / خدمات / سياحة وفنادق) ──
function MyBookings({ uid }) {
  const { data } = useLiveShared('bookings', { filters: { customer_id: uid }, order: '-createdAt', limit: 100 })
  if (!data.length) return null
  return (
    <section className="mt-7">
      <h2 className="font-display font-extrabold text-[21px] text-primary mb-3">حجوزاتي ({data.length})</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {data.map((b) => (
          <div key={b.id} className="card p-4">
            <div className="flex justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-[18px] flex items-center gap-1.5"><CalendarClock className="w-4 h-4 text-primary shrink-0" />{b.store_name}</p>
                <p className="text-stone-500 text-[16px]">#{b.order_no} · {fmtDate(b.createdAt)}</p>
              </div>
              <span className={`shrink-0 h-fit text-[13px] font-bold rounded-full px-3 py-1 ${b.status === 'rejected' ? 'bg-red-50 text-red-700' : b.status === 'new' ? 'bg-amber-50 text-amber-800' : 'bg-primary text-white'}`}>{BOOKING_LABEL[b.status] || b.status}</span>
            </div>
            <div className="mt-2 text-[16px] space-y-1">
              {b.preferred_day && <p>اليوم المطلوب: <b>{dateOnly(b.preferred_day)}</b></p>}
              {b.reason && <p className="break-words">سبب الزيارة: {b.reason}</p>}
              {b.store_phone && <p><a href={`tel:${b.store_phone}`} className="text-primary font-bold inline-flex items-center gap-1.5" dir="ltr"><Phone className="w-4 h-4" />{b.store_phone}</a></p>}
            </div>
            {b.status === 'new' && <p className="mt-2 text-stone-500 text-[16px]">المكان هيتصل بيك على رقمك لتأكيد الميعاد.</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

export default function Orders() {
  const me = useMe()
  return (
    <div className={PAGE}>
      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] md:pt-8">
        <h1 className="font-display font-extrabold text-[28px] text-primary">طلباتي</h1>
        {me.loading ? <PageLoader /> : !me.user ? (
          <Empty icon={ReceiptText} title="سجّل دخولك" text="عشان تشوف طلباتك وتتابعها">
            <Btn onClick={() => openCustomerLogin()}>تسجيل الدخول</Btn>
          </Empty>
        ) : (
          <>
            <MyRx uid={me.user.id} />
            <MyBookings uid={me.user.id} />
            <MyOrders uid={me.user.id} />
          </>
        )}
      </div>
    </div>
  )
}
