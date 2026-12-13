import React, { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom'
import { ArrowRight, CalendarClock, CheckCircle2, LogIn, Phone, MapPin } from 'lucide-react'
import { db } from '../../lib/db'
import { team } from '../../lib/team'
import { useLiveShared } from '../../lib/useLive'
import { Btn, Field, Empty, PageLoader, toast } from '../../components/ui'
import { openCustomerLogin } from '../../components/CustomerLogin'
import { useMe, getGids, errText, USER_ROLES, normalizePhone, isStoreActive, categoryMode, BOOKING_LABEL, brandName } from '../../shared'

// طلب حجز موعد (عيادات / خدمات / سياحة وفنادق).
// الحجز مبيتأكدش أوتوماتيك — المكان بيتصل بالعميل ويغيّر الحالة من لوحته.
export default function BookAppointment() {
  const { catId, storeId } = useParams()
  // ?item=اسم الصنف — بييجي من زرار «حجز» بتاع الصنف
  const [params] = useSearchParams()
  const wantedItem = (params.get('item') || '').trim().slice(0, 120)
  const nav = useNavigate()
  const me = useMe()
  const { data: cats } = useLiveShared('categories', { order: 'sort' })
  const { data: stores, loading } = useLiveShared('stores')
  const cat = cats.find((c) => c.id === catId)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [reason, setReason] = useState(wantedItem)
  const [day, setDay] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)

  useEffect(() => {
    if (!me.user) return
    setName((n) => n || me.member?.displayName || '')
    setPhone((p) => p || normalizePhone(me.member?.handle || ''))
  }, [me.user, me.member])

  const store = useMemo(
    () => stores.find((s) => s.id === storeId && !s.suspended && !s.is_demo && isStoreActive(s)) || null,
    [stores, storeId]
  )

  const signIn = () => openCustomerLogin()

  const submit = async () => {
    setErr('')
    if (!me.user) return signIn()
    if (!store) return setErr('افتح صفحة المكان من قسمه واضغط «طلب حجز موعد»')
    const p = normalizePhone(phone)
    if (!name.trim()) return setErr('اكتب اسمك')
    if (p.length < 8) return setErr('اكتب رقم تليفون صحيح')
    if (!reason.trim()) return setErr('اكتب سبب الزيارة')
    if (!day) return setErr('اختار اليوم اللي يناسبك')
    setBusy(true)
    try {
      const gids = await getGids()
      const owner = store.owner_id || ''
      const row = await db.insertShared('bookings', {
        order_no: String(Date.now()).slice(-6),
        status: 'new',
        category_id: store.category_id,
        store_id: store.id,
        store_name: store.name,
        store_phone: store.phone || '',
        owner_id: owner,
        governorate_id: store.governorate_id || '',
        customer_id: me.user.id,
        customer_name: name.trim(),
        customer_phone: p,
        reason: reason.trim(),
        service: wantedItem,
        preferred_day: day,
      }, undefined, owner
        ? { groupId: gids.users, visibleTo: 'user:' + owner, writableBy: 'user:' + owner, writableFields: ['status'] }
        : { groupId: gids.users, visibleTo: 'creator-and-admin', writableBy: 'admins' })
      toast('تم إرسال طلب الحجز ✓')
      setDone({ row, store })
    } catch (e) {
      setErr(errText(e, 'مقدرناش نبعت طلب الحجز، حاول تاني'))
    } finally { setBusy(false) }
  }

  if (loading) return <PageLoader />

  if (done) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+1rem)] pb-16">
          <div className="card p-6 text-center mt-6">
            <CheckCircle2 className="w-16 h-16 text-primary mx-auto" />
            <p className="font-display font-extrabold text-[24px] text-primary mt-3">تم إرسال طلب الحجز</p>
            <p className="text-stone-600 mt-2 leading-relaxed">
              طلبك وصل لـ <b>{done.store.name}</b>. المكان هيتصل بيك على رقم{' '}
              <b dir="ltr">{done.row.customer_phone}</b> لتأكيد الميعاد.
            </p>
            <p className="text-stone-500 mt-2">الحجز مش بيتأكد أوتوماتيك من التطبيق — التأكيد بيحصل في المكالمة.</p>
            <div className="mt-5 space-y-2">
              <Btn className="w-full" onClick={() => nav('/orders')}>متابعة حالة الحجز من «طلباتي»</Btn>
              <Btn variant="soft" className="w-full" onClick={() => nav('/')}>رجوع للرئيسية</Btn>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] md:pt-8 pb-8">
          <div className="flex items-center gap-2">
            <button onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} className="w-11 h-11 rounded-full bg-secondary flex items-center justify-center" aria-label="رجوع"><ArrowRight className="w-5 h-5" /></button>
            <div>
              <h1 className="font-display font-extrabold text-[24px] text-primary leading-tight">طلب حجز موعد</h1>
              {cat && <p className="text-stone-500 text-[16px]">{cat.icon} {cat.name}</p>}
            </div>
          </div>

          {!me.user && !me.loading && (
            <div className="card p-5 mt-5 text-center">
              <LogIn className="w-9 h-9 text-primary mx-auto" />
              <p className="font-bold text-[18px] mt-2">سجّل دخولك عشان تحجز</p>
              <p className="text-stone-500 mt-1">الحسابات الجديدة بتتفعّل بعد موافقة الإدارة.</p>
              <Btn className="w-full mt-4" onClick={signIn}>تسجيل الدخول / حساب جديد</Btn>
            </div>
          )}

          <div className="space-y-4 mt-5">
            {store ? (
              <Field label="المكان">
                <div className="card p-3">
                  <p className="font-bold text-[17px]">{store.name}</p>
                  <p className="text-stone-500 text-[15px]">{cat ? `${cat.icon || ''} ${cat.name}` : 'حجز موعد'}</p>
                  {wantedItem && <p className="text-primary font-bold text-[15px] mt-1">الخدمة المطلوبة: {wantedItem}</p>}
                </div>
              </Field>
            ) : (
              <div className="rounded-2xl bg-amber-50 text-amber-900 p-4 font-semibold leading-relaxed">
                الحجز بيبقى من جوّه المكان نفسه. افتح المكان من قسمه واختاره، وبعدها اضغط «طلب حجز موعد».
              </div>
            )}
            {store?.address && (
              <p className="text-stone-500 -mt-2 flex gap-1.5 text-[16px]"><MapPin className="w-4 h-4 mt-0.5 shrink-0" /><span className="break-words">{store.address}</span></p>
            )}

            <Field label="اسمك">
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="رقم تليفونك" hint="المكان هيتصل بيك على الرقم ده">
              <input className="field" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label={wantedItem ? 'سبب الزيارة / تفاصيل الحجز' : 'سبب الزيارة'}>
              <textarea className="field min-h-[90px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: كشف عام، متابعة، صيانة…" />
            </Field>
            <Field label="اليوم اللي يناسبك">
              <input className="field" dir="ltr" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            </Field>

            {store?.phone && (
              <a href={`tel:${store.phone}`} className="min-h-[48px] rounded-2xl bg-secondary text-primary font-bold inline-flex items-center gap-2 px-4">
                <Phone className="w-4 h-4" />اتصل بالمكان <span dir="ltr">{store.phone}</span>
              </a>
            )}

            <div className="rounded-2xl bg-secondary text-primary p-4 text-[16px] leading-relaxed font-semibold">
              <CalendarClock className="w-5 h-5 inline-block ml-1" />
              بالضغط على «إرسال طلب الحجز»، الطلب بيروح للمكان وهو اللي بيتصل بيك ويأكد الميعاد تليفونيًا.
            </div>

            {err && <p className="text-red-600 font-bold">{err}</p>}
            <Btn className="w-full !min-h-[56px] text-[18px]" busy={busy} disabled={!me.user || !store} onClick={submit}>إرسال طلب الحجز</Btn>
          </div>
        </div>
      </div>
    </div>
  )
}
