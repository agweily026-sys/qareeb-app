import React, { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Phone, XCircle, Bike, PackageCheck, Star, Store, Ban } from 'lucide-react'
import { useLiveShared } from '../../lib/useLive'
import { auth } from '../../lib/auth'
import { db } from '../../lib/db'
import { Empty, PageLoader, Btn, Sheet, toast } from '../../components/ui'
import { RatingSheet } from '../../components/Notifications'
import { isRated, sendNotes } from '../../notify'
import {
  PAGE, egp, fmtDate, CUSTOMER_STEPS, customerStep, errText, ORDER_LABEL, orderStatusLabel,
  unitStatus, CUSTOMER_CANCEL_REASONS, CUSTOMER_CANCELABLE, partsReady,
} from '../../shared'

const ENDED = ['rejected', 'canceled']

export default function OrderDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const uid = auth.getCurrentUser()?.id || ''
  const { data, loading } = useLiveShared('orders', { filters: { customer_id: uid }, order: '-createdAt', limit: 200 })
  const { data: stores } = useLiveShared('stores')
  const [busy, setBusy] = useState(false)
  const [rateOpen, setRateOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [, bump] = useState(0)

  // الرابط ممكن يكون رقم الطلب المجمع أو رقم جزء من أجزائه
  const hit = data.find((x) => x.id === id || x.bundle_id === id)
  const key = hit ? (hit.bundle_id || hit.id) : ''
  const parts = hit
    ? data.filter((x) => (x.bundle_id || x.id) === key).sort((a, b) => (Number(a.bundle_part) || 0) - (Number(b.bundle_part) || 0))
    : []

  if (loading) return <PageLoader />
  if (!hit) return <div className={PAGE}><Empty title="الطلب مش موجود" /></div>

  const bundle = parts.length > 1 || !!hit.bundle_id
  const live = parts.filter((p) => !ENDED.includes(p.status))
  const status = unitStatus(parts)
  const step = customerStep(status, partsReady(parts))
  const orderNo = hit.bundle_no || hit.order_no
  const capPart = parts.find((p) => p.captain_name)
  const subtotal = live.reduce((s, p) => s + (Number(p.subtotal) || 0), 0)
  const fees = live.reduce((s, p) => s + (Number(p.delivery_fee) || 0), 0)
  const total = subtotal + fees
  const canceledPart = parts.find((p) => p.status === 'canceled')
  const canRate = status === 'completed' && !!capPart?.captain_id && !isRated(`${hit.id}:customer`)
  // الإلغاء متاح طول ما كل أجزاء الطلب «تم الاستلام» أو «جاري التجهيز»
  const canCancel = live.length > 0 && live.every((p) => CUSTOMER_CANCELABLE.includes(p.status))
  const storePhone = (p) => p.store_phone || (stores || []).find((s) => s.id === p.store_id)?.phone || ''

  // العميل أكد الاستلام ← الطلب كله يتقفل وتظهر شاشة التقييم
  const confirmReceived = async () => {
    setBusy(true)
    try {
      const ready = parts.filter((p) => p.status === 'delivered')
      await db.batch(ready.map((p) => ({ action: 'updateShared', collection: 'orders', id: p.id, data: { status: 'completed' }, expect: { status: 'delivered' } })))
      toast('تم تأكيد استلام طلبك ✓')
      if (capPart?.captain_id) setRateOpen(true)
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  const doCancel = async (reason) => {
    setBusy(true)
    try {
      const now = new Date().toISOString()
      await db.batch(live.map((p) => ({
        action: 'updateShared', collection: 'orders', id: p.id,
        data: { status: 'canceled', canceled_by_role: 'customer', cancel_reason: reason, canceled_at: now, prev_status: p.status },
        expect: { status: p.status },
      })))
      // إشعار فوري: المتاجر اللي في الطلب + الكابتن لو اتعين + الإدارة
      const title = `العميل لغى الطلب رقم ${orderNo} - السبب: ${reason}`
      const capNoted = new Set()
      live.forEach((p, i) => {
        const o = { ...p, order_no: orderNo }
        const notes = [
          ...(i === 0 ? [{ role: 'admin', title, status: 'ملغي من العميل', kind: 'canceled' }] : []),
          ...(!p.merchant_hidden && p.merchant_id ? [{ role: 'merchant', userId: p.merchant_id, title, status: 'ملغي من العميل', kind: 'canceled' }] : []),
        ]
        if (p.captain_id && !capNoted.has(p.captain_id)) { capNoted.add(p.captain_id); notes.push({ role: 'captain', userId: p.captain_id, title, status: 'ملغي من العميل', kind: 'canceled' }) }
        sendNotes(o, uid, notes)
      })
      setCancelOpen(false)
      toast('اتلغى طلبك')
    } catch (e) {
      toast(e?.code === 'EXPECT_FAILED' || e?.code === 'RULE_DENIED' ? 'الطلب اتحرك خلاص ومينفعش يتلغي دلوقتي' : errText(e))
    } finally { setBusy(false) }
  }

  return (
    <div className={PAGE}>
      <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] md:pt-8">
        <div className="flex items-center gap-2">
          <button onClick={() => nav('/orders')} className="w-11 h-11 rounded-full bg-secondary flex items-center justify-center" aria-label="رجوع"><ArrowRight className="w-5 h-5" /></button>
          <div>
            <h1 className="font-display font-extrabold text-[24px] text-primary leading-tight">طلب #{orderNo}</h1>
            <p className="text-stone-500 text-[16px]">{fmtDate(hit.createdAt)}{bundle ? ` · ${parts.length} متاجر` : ''}</p>
          </div>
        </div>

        {status === 'canceled' ? (
          <div className="card p-5 mt-5 text-center">
            <Ban className="w-12 h-12 text-red-600 mx-auto" />
            <p className="font-display font-extrabold text-[22px] mt-2">{orderStatusLabel(canceledPart)}</p>
            {canceledPart?.cancel_reason && <p className="text-stone-700 mt-1 font-semibold break-words">السبب: {canceledPart.cancel_reason}</p>}
            {canceledPart?.canceled_at && <p className="text-stone-500 mt-1 text-[15px]">{fmtDate(canceledPart.canceled_at)}</p>}
          </div>
        ) : status === 'rejected' ? (
          <div className="card p-5 mt-5 text-center">
            <XCircle className="w-12 h-12 text-red-600 mx-auto" />
            <p className="font-display font-extrabold text-[22px] mt-2">{bundle ? 'المتاجر رفضت الطلب' : 'المتجر رفض الطلب'}</p>
            <p className="text-stone-500 mt-1">ممكن تتصل بالمتجر أو تطلب من متجر تاني.</p>
          </div>
        ) : (
          <div className="bg-primary text-white rounded-[28px] p-5 mt-5">
            <p className="text-white/70">حالة الطلب</p>
            <p className="font-display font-extrabold text-[28px]">{status === 'delivered' ? 'أكد استلام طلبك' : CUSTOMER_STEPS[Math.max(step, 0)]}</p>
            <div className="mt-5 space-y-0">
              {CUSTOMER_STEPS.map((s, i) => {
                const done = i <= step
                return (
                  <div key={s} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className={`w-9 h-9 rounded-full flex items-center justify-center font-bold ${done ? 'bg-white text-primary' : 'bg-white/15 text-white/60'}`}>
                        {done ? <Check className="w-5 h-5" /> : i + 1}
                      </span>
                      {i < CUSTOMER_STEPS.length - 1 && <span className={`w-0.5 h-7 ${i < step ? 'bg-white' : 'bg-white/20'}`} />}
                    </div>
                    <p className={`pt-1.5 font-bold text-[17px] ${done ? 'text-white' : 'text-white/55'}`}>{s}</p>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {status === 'delivered' && (
          <div className="card p-5 mt-4 text-center ring-2 ring-primary">
            <PackageCheck className="w-11 h-11 text-primary mx-auto" />
            <p className="font-display font-extrabold text-[21px] text-primary mt-2">الكابتن سلّمك الطلب؟</p>
            <p className="text-stone-500 mt-1">أكد استلامك عشان نقفل الطلب.</p>
            <Btn className="w-full mt-4 !min-h-[56px] text-[18px]" busy={busy} onClick={confirmReceived}><Check className="w-5 h-5" />أكدت الاستلام</Btn>
          </div>
        )}

        {canRate && (
          <div className="card p-4 mt-4 flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-amber-50 flex items-center justify-center"><Star className="w-6 h-6 fill-amber-400 text-amber-400" /></span>
            <p className="flex-1 font-bold">قيّم الكابتن اللي وصّلك</p>
            <Btn className="!min-h-[44px]" onClick={() => setRateOpen(true)}>تقييم</Btn>
          </div>
        )}

        {/* حالة الكابتن */}
        {!ENDED.includes(status) && (
          <div className="card p-4 mt-4 flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center shrink-0"><Bike className="w-6 h-6 text-primary" /></span>
            <div className="flex-1 min-w-0">
              <p className="text-stone-500 text-[16px]">الكابتن</p>
              <p className="font-bold">{capPart?.captain_name || (status === 'new' ? 'بعد ما المتجر يستلم الطلب' : 'لسه بندوّر على كابتن')}</p>
            </div>
            {capPart?.captain_phone && <a href={`tel:${capPart.captain_phone}`} className="min-h-[44px] px-4 rounded-xl bg-primary text-white font-bold flex items-center gap-1.5 shrink-0"><Phone className="w-4 h-4" />اتصال</a>}
          </div>
        )}

        {/* كل متجر لوحده: حالته ورقمه ومنتجاته */}
        {parts.map((p) => {
          const phone = storePhone(p)
          const showPhone = ['confirmed', 'picked_up', 'on_the_way', 'arrived', 'delivered'].includes(p.status) && phone
          const bad = ENDED.includes(p.status)
          return (
            <div key={p.id} className={`card p-4 mt-4 space-y-2 ${bad ? 'opacity-70' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-bold text-primary text-[18px] flex items-center gap-1.5 min-w-0"><Store className="w-5 h-5 shrink-0" /><span className="break-words">{p.store_name}</span></p>
                <span className={`shrink-0 text-[13px] font-bold rounded-full px-3 py-1 ${bad ? 'bg-red-50 text-red-700' : 'bg-white text-primary'}`}>{orderStatusLabel(p)}</span>
              </div>
              {/* رقم المتجر من أول ما يستلم الطلب لحد ما الطلب يتقفل */}
              {showPhone && (
                <div className="rounded-2xl bg-white p-3">
                  <p className="font-bold text-[16px]">للتواصل مع المتجر: <span dir="ltr" className="text-primary">{phone}</span></p>
                  <a href={`tel:${phone}`} className="mt-2 min-h-[46px] w-full rounded-xl bg-primary text-white font-bold flex items-center justify-center gap-2"><Phone className="w-4 h-4" />اتصل بالمتجر</a>
                </div>
              )}
              {(p.items || []).map((i) => (
                <div key={i.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{i.qty} × {i.name}</span><span className="shrink-0">{egp(i.price * i.qty)}</span></div>
              ))}
              <div className="flex justify-between text-stone-500 text-[16px] border-t border-black/5 pt-2"><span>سعر المنتجات</span><span>{egp(p.subtotal)}</span></div>
              <div className="flex justify-between text-stone-500 text-[16px]"><span>توصيل</span><span>{Number(p.delivery_fee) > 0 ? egp(p.delivery_fee) : 'مجانًا'}</span></div>
            </div>
          )
        })}

        <div className="card p-4 mt-4 space-y-1.5">
          <div className="flex justify-between"><span>سعر الطلب</span><span>{egp(subtotal)}</span></div>
          <div className="flex justify-between"><span>رسوم التوصيل</span><span>{fees > 0 ? egp(fees) : <b className="text-primary">مجانًا</b>}</span></div>
          <div className="flex justify-between font-extrabold text-[19px] text-primary"><span>الإجمالي (كاش)</span><span>{egp(total)}</span></div>
        </div>
        <div className="card p-4 mt-4">
          <p className="text-stone-500 text-[16px]">التوصيل إلى</p>
          {hit.district_name && <p className="font-bold">{hit.district_name}</p>}
          <p className="break-words">{hit.address}</p>
          {hit.notes && <p className="text-stone-500 mt-1 break-words">ملاحظات: {hit.notes}</p>}
        </div>

        {canCancel && (
          <Btn variant="danger" className="w-full mt-4 !min-h-[54px]" onClick={() => setCancelOpen(true)}><Ban className="w-5 h-5" />إلغاء الطلب</Btn>
        )}
      </div>
      <CancelSheet open={cancelOpen} busy={busy} onClose={() => setCancelOpen(false)} onConfirm={doCancel} />
      <RatingSheet open={rateOpen} onClose={() => { setRateOpen(false); bump((n) => n + 1) }} side="customer" order={hit} fromId={uid} toId={capPart?.captain_id} />
    </div>
  )
}

function CancelSheet({ open, onClose, onConfirm, busy }) {
  const [pick, setPick] = useState('')
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const submit = () => {
    if (!pick) return setErr('اختار السبب')
    const reason = pick === 'سبب تاني' ? text.trim() : [pick, text.trim()].filter(Boolean).join(' — ')
    if (!reason) return setErr('اكتب السبب')
    setErr('')
    onConfirm(reason)
  }
  return (
    <Sheet open={open} onClose={onClose} title="ليه عايز تلغي؟"
      footer={<div className="flex gap-3"><Btn variant="danger" className="flex-1" busy={busy} onClick={submit}>إلغاء الطلب</Btn><Btn variant="soft" className="flex-1" onClick={onClose}>رجوع</Btn></div>}>
      <div className="space-y-2">
        {CUSTOMER_CANCEL_REASONS.map((r) => (
          <button key={r} type="button" onClick={() => { setPick(r); setErr('') }}
            className={`w-full min-h-[52px] rounded-2xl px-4 text-right font-bold flex items-center justify-between ${pick === r ? 'bg-primary text-white' : 'bg-secondary text-stone-800'}`}>
            {r}{pick === r && <Check className="w-5 h-5" />}
          </button>
        ))}
        <textarea className="field min-h-[80px] mt-2" value={text} onChange={(e) => setText(e.target.value)}
          placeholder={pick === 'سبب تاني' ? 'اكتب السبب' : 'اكتب أي تفاصيل (اختياري)'} />
        {err && <p className="text-red-600 font-semibold">{err}</p>}
      </div>
    </Sheet>
  )
}
