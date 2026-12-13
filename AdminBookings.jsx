import React, { useState } from 'react'
import { CalendarClock, Phone, Pill, FileImage } from 'lucide-react'
import { db } from '../../lib/db'
import { useLiveShared } from '../../lib/useLive'
import { Btn, Empty, PageLoader, Img, toast } from '../../components/ui'
import { fmtDate, errText, BOOKING_LABEL, BOOKING_ACTIONS, dateOnly, egp } from '../../shared'

const FILTERS = [
  { id: 'all', label: 'الكل' },
  { id: 'new', label: 'جديد', match: ['new'] },
  { id: 'decided', label: 'تم التعامل', match: ['confirmed_phone', 'booked', 'rejected'] },
]

// كل طلبات الحجز (عيادات / خدمات / سياحة وفنادق) + طلبات دواء الصيدليات
export default function AdminBookings() {
  const { data: bookings, loading } = useLiveShared('bookings', { order: '-createdAt', limit: 300 })
  const { data: rx } = useLiveShared('rx_orders', { order: '-createdAt', limit: 300 })
  const [f, setF] = useState('all')
  const [busyId, setBusyId] = useState('')
  const [tab, setTab] = useState('bookings')

  const match = FILTERS.find((x) => x.id === f)?.match
  const rows = match ? bookings.filter((b) => match.includes(b.status)) : bookings

  const setStatus = async (b, to) => {
    setBusyId(b.id)
    try { await db.updateShared('bookings', b.id, { status: to }); toast('تم تحديث الحجز ✓') }
    catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }

  return (
    <div>
      <h1 className="font-display font-extrabold text-[26px] text-primary mb-4">الحجوزات</h1>

      <div className="flex gap-2 mb-4 overflow-x-auto">
        {[{ id: 'bookings', label: `حجوزات المواعيد (${bookings.length})` }, { id: 'rx', label: `طلبات دواء (${rx.length})` }].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`shrink-0 min-h-[44px] px-4 rounded-full font-bold ${tab === t.id ? 'bg-primary text-white' : 'bg-secondary text-primary'}`}>{t.label}</button>
        ))}
      </div>

      {tab === 'bookings' ? (
        loading ? <PageLoader /> : (
          <>
            <div className="flex gap-2 mb-4 overflow-x-auto">
              {FILTERS.map((x) => (
                <button key={x.id} onClick={() => setF(x.id)} className={`shrink-0 min-h-[44px] px-4 rounded-full font-bold ${f === x.id ? 'bg-primary text-white' : 'bg-secondary text-primary'}`}>{x.label}</button>
              ))}
            </div>
            {rows.length === 0 ? <Empty icon={CalendarClock} title="مفيش حجوزات" text="طلبات الحجز من العملاء هتظهر هنا" /> : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {rows.map((b) => (
                  <div key={b.id} className={`card p-4 ${b.status === 'new' ? 'ring-2 ring-primary' : ''}`}>
                    <div className="flex justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-[18px]">{b.store_name}</p>
                        <p className="text-stone-500 text-[16px]">#{b.order_no} · {fmtDate(b.createdAt)}</p>
                      </div>
                      <span className={`shrink-0 h-fit text-[13px] font-bold rounded-full px-3 py-1 ${b.status === 'rejected' ? 'bg-red-50 text-red-700' : b.status === 'new' ? 'bg-amber-50 text-amber-800' : 'bg-primary text-white'}`}>{BOOKING_LABEL[b.status] || b.status}</span>
                    </div>
                    <div className="mt-2 text-[16px] space-y-1">
                      <p>العميل: <b>{b.customer_name}</b></p>
                      {b.customer_phone && <a href={`tel:${b.customer_phone}`} className="text-primary font-bold inline-flex items-center gap-1.5" dir="ltr"><Phone className="w-4 h-4" />{b.customer_phone}</a>}
                      {b.preferred_day && <p>اليوم المطلوب: <b>{dateOnly(b.preferred_day)}</b></p>}
                      {b.reason && <p className="break-words">سبب الزيارة: {b.reason}</p>}
                    </div>
                    {b.status === 'new' && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {BOOKING_ACTIONS.map((a) => (
                          <Btn key={a.to} variant={a.to === 'rejected' ? 'danger' : a.to === 'booked' ? 'primary' : 'soft'} className="!min-h-[44px] text-[15px]" busy={busyId === b.id} onClick={() => setStatus(b, a.to)}>{a.label}</Btn>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )
      ) : (
        rx.length === 0 ? <Empty icon={Pill} title="مفيش طلبات دواء" text="طلبات الصيدليات هتظهر هنا" /> : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {rx.map((r) => (
              <div key={r.id} className="card p-4">
                <div className="flex justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[18px]">{r.store_name}</p>
                    <p className="text-stone-500 text-[16px]">#{r.order_no} · {fmtDate(r.createdAt)}</p>
                  </div>
                  <span className={`shrink-0 h-fit text-[13px] font-bold rounded-full px-3 py-1 ${r.status === 'rejected' ? 'bg-red-50 text-red-700' : r.status === 'confirmed' ? 'bg-primary text-white' : 'bg-white text-primary'}`}>
                    {r.status === 'rejected' ? 'العميل رفض' : r.status === 'confirmed' ? 'العميل وافق' : r.price == null ? 'مستني سعر' : 'السعر اتبعت'}
                  </span>
                </div>
                <div className="mt-2 text-[16px] space-y-1">
                  <p>العميل: <b>{r.customer_name}</b> {r.customer_phone && <a href={`tel:${r.customer_phone}`} className="text-primary font-bold" dir="ltr">{r.customer_phone}</a>}</p>
                  <p className="break-words">{r.district_name} · {r.address}</p>
                  {(r.items || []).length > 0 && <p className="break-words">الأدوية: {(r.items || []).join('، ')}</p>}
                  {r.price != null && <p className="font-bold text-primary">السعر: {egp(r.price)}</p>}
                </div>
                {r.prescription && (
                  <a href={r.prescription} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 text-primary font-bold text-[16px]">
                    <FileImage className="w-4 h-4" />صورة الروشتة
                  </a>
                )}
              </div>
            ))}
          </div>
        )
      )}
    </div>
  )
}
