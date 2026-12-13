import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ArrowRight, LocateFixed, MapPin, Banknote, LogIn, Check, Search, Loader2, Phone } from 'lucide-react'
import { db } from '../../lib/db'
import { useLiveShared } from '../../lib/useLive'
import { Btn, Sheet, Empty, PageLoader, toast } from '../../components/ui'
import { openCustomerLogin } from '../../components/CustomerLogin'
import MapView from '../../components/MapView'
import BannerSlot from '../../components/BannerSlot'
import { maps } from '../../lib/maps'
import { sendNotes, NOTE } from '../../notify'
import { addressFromPoint, searchAddress } from '../../geo'
import {
  egp,
  useCart,
  cartStore,
  cartTotal,
  cartGroups,
  useMe,
  getGids,
  requestLocation,
  silentLocation,
  errText,
  deliveryFeeFor,
  deliveryType,
  isStoreActive,
  useMultiStoreCart,
  MATROUH_CENTER,
} from '../../shared'

const LOC_KEY = 'qareeb_order_loc'
function savedLoc() {
  try {
    const v = JSON.parse(localStorage.getItem(LOC_KEY) || 'null')
    return v && v.lat != null && v.lng != null ? v : null
  } catch {
    return null
  }
}

function Err({ text }) {
  if (!text) return null
  return <p className="text-red-600 text-[15px] font-semibold mt-1.5 leading-snug">{text}</p>
}
const fieldCls = (bad) => `field ${bad ? '!border-red-500 ring-2 ring-red-200' : ''}`

export default function Checkout() {
  const nav = useNavigate()
  const cart = useCart()
  const me = useMe()
  const { data: stores } = useLiveShared('stores')
  const { data: zones } = useLiveShared('zones')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [landmark, setLandmark] = useState('')
  const [notes, setNotes] = useState('')
  const [err, setErr] = useState('')
  const [errs, setErrs] = useState({})
  const [busy, setBusy] = useState(false)
  const [locBusy, setLocBusy] = useState(false)
  const [place, setPlace] = useState(savedLoc)
  const [mapOpen, setMapOpen] = useState(false)
  const [locMsg, setLocMsg] = useState('')
  const [pin, setPin] = useState(null)
  const [addrBusy, setAddrBusy] = useState(false)
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const typedRef = useRef(false)
  const searchTimer = useRef(null)

  useEffect(() => {
    const initialPhone = me?.member?.handle || me?.user?.phone || me?.user?.handle || ''
    if (initialPhone && !phone) {
      setPhone(String(initialPhone))
    }
  }, [me?.member?.handle, me?.user?.phone, me?.user?.handle])

  const multi = useMultiStoreCart()
  const groups = cartGroups(cart)
  const groupStores = groups.map((g) => stores.find((s) => s.id === g.id))
  const subtotal = cartTotal(cart)
  const kmFor = (s, p) =>
    p && s?.lat != null && s?.lng != null ? maps.distance(p.lat, p.lng, s.lat, s.lng) / 1000 : null
  const feeOf = (s, p = place) => deliveryFeeFor(s, { km: kmFor(s, p), zones, addressText: address })
  const perStoreFees = groupStores.map((s) => (s ? feeOf(s) : 0))
  const fee = perStoreFees.reduce((s, f) => s + f, 0)
  const total = subtotal + fee
  const feeText = fee === 0 ? 'مجانًا' : egp(fee)

  const fillAddress = async (p, force = false) => {
    if (!p) return
    if (typedRef.current && !force) return
    setAddrBusy(true)
    const a = await addressFromPoint(p.lat, p.lng)
    setAddrBusy(false)
    if (a && (force || !typedRef.current)) {
      setAddress(a)
      typedRef.current = false
      setErrs((e) => ({ ...e, address: '' }))
    }
  }

  useEffect(() => {
    let alive = true
    if (place) {
      fillAddress(place)
    } else {
      silentLocation().then((r) => {
        if (!alive || !r) return
        const p = { lat: r.lat, lng: r.lng }
        setPlace(p)
        try {
          localStorage.setItem(LOC_KEY, JSON.stringify(p))
        } catch {}
        fillAddress(p)
      })
    }
    return () => {
      alive = false
      clearTimeout(searchTimer.current)
    }
  }, [])

  if (cart.items.length === 0) {
    return (
      <div className="h-full overflow-y-auto">
        <Empty title="السلة فاضية" text="ضيف منتجات الأول">
          <Link to="/">
            <Btn>تصفح المتاجر</Btn>
          </Link>
        </Empty>
      </div>
    )
  }
  if (me.loading) return <PageLoader />

  const savePlace = (p, { fill = true } = {}) => {
    setPlace(p)
    try {
      localStorage.setItem(LOC_KEY, JSON.stringify(p))
    } catch {}
    setMapOpen(false)
    setLocMsg('')
    setErr('')
    setErrs((e) => ({ ...e, place: '' }))
    if (fill) fillAddress(p, true)
  }

  const useMine = async () => {
    setLocBusy(true)
    setLocMsg('')
    const r = await requestLocation()
    setLocBusy(false)
    if (r.ok) savePlace({ lat: r.lat, lng: r.lng })
    else
      setLocMsg(
        r.code === 'denied'
          ? 'الموقع مقفول. شغّله من إعدادات الموبايل أو حدد على الخريطة.'
          : 'مقدرناش نحدد موقعك، جرّب تحدد على الخريطة.'
      )
  }

  const onAddressChange = (v) => {
    setAddress(v)
    typedRef.current = true
    setErrs((e) => ({ ...e, address: '' }))
    clearTimeout(searchTimer.current)
    if (v.trim().length < 3) {
      setResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    searchTimer.current = setTimeout(async () => {
      const list = await searchAddress(v)
      setResults(list)
      setSearching(false)
    }, 700)
  }

  const pickResult = (r) => {
    setAddress(r.label)
    typedRef.current = false
    setResults([])
    savePlace({ lat: r.lat, lng: r.lng }, { fill: false })
  }

  const orderData = (fresh, items, sub, orderFee, hideFromMerchant, orderNo, pos, cleanPhone) => {
    const addr = address.trim()
    const mark = landmark.trim()
    return {
      order_no: orderNo,
      status: 'new',
      payment: 'cash',
      customer_id: me?.user?.id || 'guest',
      customer_name: me?.member?.displayName || me?.user?.displayName || me?.user?.name || 'عميل',
      customer_phone: cleanPhone,
      phone: cleanPhone,
      merchant_id: fresh.owner_id,
      store_id: fresh.id,
      store_name: fresh.name,
      store_phone: fresh.phone || '',
      store_address: fresh.address || '',
      store_lat: fresh.lat,
      store_lng: fresh.lng,
      items,
      subtotal: sub,
      delivery_fee: orderFee,
      total: sub + orderFee,
      governorate_id: fresh.governorate_id || '',
      zone_id: '',
      zone_name: '',
      district_id: '',
      district_name: '',
      address: mark ? `${addr} — علامة مميزة: ${mark}` : addr,
      address_text: addr,
      landmark: mark,
      notes: notes.trim(),
      delivery_type: deliveryType(fresh),
      ...(kmFor(fresh, pos) != null ? { distance_km: Math.round(kmFor(fresh, pos) * 10) / 10 } : {}),
      lat: pos.lat,
      lng: pos.lng,
      merchant_hidden: hideFromMerchant,
    }
  }

  const placeOrder = async (pos) => {
    setBusy(true)
    setErr('')
    try {
      const cleanPhone = phone.trim()
      const gids = await getGids().catch(() => ({ users: null }))
      const cfg = await db.getShared('settings', 'main').catch(() => null)
      if (groups.length > 1 && !cfg?.multi_store_cart) {
        throw { say: 'الطلب من أكتر من متجر موقوف دلوقتي، سيب متجر واحد في السلة' }
      }
      if (groups.length > 20) {
        throw { say: 'أقصى عدد 20 متجر في الطلب الواحد' }
      }

      const orderNo = String(Date.now()).slice(-6)
      const bundle =
        groups.length > 1
          ? {
              bundle_id: crypto.randomUUID(),
              bundle_no: orderNo,
              bundle_size: groups.length,
              bundle_stores: groups.map((g) => g.name),
            }
          : null

      const createdOrders = []
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi]
        const fresh = (await db.getShared('stores', g.id).catch(() => null)) || groupStores[gi]
        if (!fresh || fresh.suspended || fresh.is_open === false) {
          throw { say: `«${g.name}» قفل دلوقتي، شيله من السلة وكمّل` }
        }
        if (!isStoreActive(fresh)) {
          throw { say: `«${g.name}» مش متاح دلوقتي، شيله من السلة وكمّل` }
        }
        if (!fresh.owner_id) {
          throw { say: `«${g.name}» مش بيستقبل طلبات دلوقتي` }
        }

        const prods = await db.selectShared('products', { store_id: g.id }).catch(() => [])
        const byId = Object.fromEntries((prods || []).map((p) => [p.id, p]))
        const items = []
        for (const i of g.items) {
          const p = byId[i.id] || i
          if (p && p.available === false) {
            throw { say: `«${i.name}» مبقاش متاح، شيله من السلة وكمّل` }
          }
          items.push({
            id: p.id || i.id,
            name: p.name || i.name,
            price: Number(p.price ?? i.price) || 0,
            qty: Number(i.qty) || 1,
          })
        }

        const sub = items.reduce((s, i) => s + i.price * i.qty, 0)
        const orderFee = feeOf(fresh, pos)
        const hideFromMerchant = !!cfg?.orders_blocked_all || !!fresh.orders_blocked
        const payload = {
          ...orderData(fresh, items, sub, orderFee, hideFromMerchant, orderNo, pos, cleanPhone),
          ...(bundle ? { ...bundle, bundle_part: gi } : {}),
        }

        const inserted = await db.insertShared('orders', payload, undefined, {
          groupId: gids?.users || null,
          visibility: 'public',
        })
        createdOrders.push(inserted || payload)
      }

      createdOrders.forEach((o, i) => {
        try {
          sendNotes(o, me?.user?.id || cleanPhone || 'customer', [
            ...(i === 0
              ? [
                  {
                    role: 'admin',
                    title: bundle ? `${NOTE.newOrderAdmin} · ${createdOrders.length} متاجر` : NOTE.newOrderAdmin,
                    status: 'جديد',
                    kind: 'new',
                  },
                ]
              : []),
            ...(o.merchant_hidden
              ? []
              : [{ role: 'merchant', userId: o.merchant_id, title: NOTE.newOrderMerchant, status: 'جديد', kind: 'new' }]),
          ])
        } catch {}
      })

      cartStore.clear()
      toast('تم إرسال طلبك ✓')
      const targetId = bundle ? bundle.bundle_id : createdOrders[0]?.id || orderNo
      nav(`/orders/${targetId}`, { replace: true })
    } catch (e) {
      setErr(errText(e, 'مقدرناش نبعت الطلب، حاول تاني'))
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    setErr('')
    const nextErrs = {}
    if (!place) {
      nextErrs.place = 'حدد موقعك الأول'
    }
    if (!phone.trim() || phone.trim().length < 8) {
      nextErrs.phone = 'اكتب رقم هاتف صحيح للتواصل معك'
    }
    if (!address.trim()) {
      nextErrs.address = 'اكتب العنوان أو اختاره من البحث'
    }
    if (Object.keys(nextErrs).length > 0) {
      setErrs(nextErrs)
      if (nextErrs.place) setErr(nextErrs.place)
      return
    }
    if (groupStores.some((s) => !s)) return setErr('فيه متجر في السلة مبقاش متاح، شيله وكمّل')
    if (groups.length > 1 && !multi) return setErr('الطلب من أكتر من متجر موقوف دلوقتي، ارجع للسلة وسيب متجر واحد')
    setErrs({})
    placeOrder(place)
  }

  const notCustomer = me.member && me.member.role !== 'customer'

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] md:pt-8 pb-8">
          <div className="flex items-center gap-2">
            <button
              onClick={() => nav('/cart')}
              className="w-11 h-11 rounded-full bg-secondary flex items-center justify-center"
              aria-label="رجوع"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <h1 className="font-display font-extrabold text-[26px] text-primary">تأكيد الطلب</h1>
          </div>

          {!me.user ? (
            <div className="card p-5 mt-5 text-center">
              <LogIn className="w-9 h-9 text-primary mx-auto" />
              <p className="font-bold text-[18px] mt-2">سجّل دخولك عشان تكمل الطلب</p>
              <p className="text-stone-500 mt-1">برقم موبايلك وكلمة السر.</p>
              <div className="mt-4 space-y-2">
                <Btn className="w-full" onClick={() => openCustomerLogin()}>
                  تسجيل الدخول
                </Btn>
                <Btn variant="soft" className="w-full" onClick={() => nav('/signup')}>
                  حساب جديد
                </Btn>
              </div>
            </div>
          ) : notCustomer ? (
            <div className="rounded-2xl bg-amber-50 text-amber-900 p-4 mt-5">
              الحساب ده مش حساب عميل. ادخل بحساب عميل عشان تطلب.
            </div>
          ) : null}

          <BannerSlot placement="checkout" bottomClass="bottom-[calc(175px+env(safe-area-inset-bottom,0px))]" />

          <div className="space-y-5 mt-5">
            <div>
              <span className="block font-bold text-[16px] mb-1.5 text-stone-800">موقع التوصيل</span>
              <div
                className={`rounded-2xl border p-3 ${
                  errs.place
                    ? 'border-red-500 ring-2 ring-red-200 bg-red-50/50'
                    : place
                      ? 'border-primary/25 bg-primary/5'
                      : 'border-amber-300 bg-amber-50'
                }`}
              >
                <div className="grid grid-cols-2 gap-2">
                  <Btn
                    variant={place ? 'soft' : 'primary'}
                    className="!min-h-[50px] !px-2 text-[15px]"
                    busy={locBusy}
                    onClick={useMine}
                  >
                    <LocateFixed className="w-5 h-5 shrink-0" />
                    استخدم موقعي
                  </Btn>
                  <Btn
                    variant="outline"
                    className="!min-h-[50px] !px-2 text-[15px]"
                    onClick={() => {
                      setPin(place)
                      setMapOpen(true)
                    }}
                  >
                    <MapPin className="w-5 h-5 shrink-0" />
                    حدد على الخريطة
                  </Btn>
                </div>
                <p className={`text-[15px] mt-2 font-semibold ${place ? 'text-primary' : 'text-amber-800'}`}>
                  {place ? 'موقعك متحدد ✓' : 'حدد موقعك الأول'}
                </p>
                {locMsg && <p className="mt-2 text-[15px] font-semibold text-red-700">{locMsg}</p>}
              </div>
              <Err text={errs.place} />
            </div>

            <div>
              <span className="block font-bold text-[16px] mb-1.5 text-stone-800">رقم الهاتف</span>
              <div className="relative">
                <Phone className="w-5 h-5 absolute right-4 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                <input
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  className={`${fieldCls(errs.phone)} pr-12 text-right`}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value)
                    setErrs((prev) => ({ ...prev, phone: '' }))
                  }}
                  placeholder="مثال: 01012345678"
                />
              </div>
              <Err text={errs.phone} />
            </div>

            <div>
              <span className="block font-bold text-[16px] mb-1.5 text-stone-800">العنوان</span>
              <div className="relative">
                <Search className="w-5 h-5 absolute right-4 top-4 text-stone-400 pointer-events-none" />
                <textarea
                  className={`${fieldCls(errs.address)} min-h-[76px] pr-12`}
                  value={address}
                  onChange={(e) => onAddressChange(e.target.value)}
                  placeholder={addrBusy ? 'بنجيب عنوانك…' : 'بيتملي من موقعك، أو اكتب مثلًا: شارع علم الروم'}
                />
                {(addrBusy || searching) && (
                  <Loader2 className="w-5 h-5 absolute left-3 top-4 animate-spin text-primary" />
                )}
              </div>
              {results.length > 0 && (
                <div className="mt-2 rounded-2xl border border-black/10 bg-white overflow-hidden divide-y divide-black/5">
                  {results.map((r, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => pickResult(r)}
                      className="w-full text-right px-4 py-3 min-h-[52px] hover:bg-secondary flex items-start gap-2"
                    >
                      <MapPin className="w-4 h-4 text-primary mt-1 shrink-0" />
                      <span className="min-w-0">
                        <span className="block font-bold text-[16px] break-words">{r.label}</span>
                        {r.full && r.full !== r.label && (
                          <span className="block text-stone-500 text-[14px] line-clamp-1">{r.full}</span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {!searching && typedRef.current && address.trim().length >= 3 && results.length === 0 && (
                <p className="text-stone-500 text-[14px] mt-1">لو العنوان مطلعش في البحث، سيبه زي ما كتبته.</p>
              )}
              <Err text={errs.address} />
            </div>

            <div>
              <span className="block font-bold text-[16px] mb-1.5 text-stone-800">علامة مميزة</span>
              <input
                className="field"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="مثال: بجوار مسجد كذا · عمارة كذا الدور كذا"
              />
            </div>

            <div>
              <span className="block font-bold text-[16px] mb-1.5 text-stone-800">ملاحظات (اختياري)</span>
              <textarea
                className="field min-h-[70px]"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي ملاحظة على الطلب"
              />
            </div>

            <div>
              <span className="block font-bold text-[16px] mb-1.5 text-stone-800">الدفع</span>
              <div className="card p-4 flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center">
                  <Banknote className="w-6 h-6 text-primary" />
                </span>
                <div>
                  <p className="font-bold">الدفع كاش عند الاستلام</p>
                  <p className="text-stone-500 text-[16px]">طريقة الدفع الوحيدة المتاحة</p>
                </div>
              </div>
            </div>

            <div>
              <span className="block font-bold text-[16px] mb-1.5 text-stone-800">بيانات الطلب</span>
              <div className="card p-4 space-y-2 text-[17px]">
                {groups.map((g, gi) => (
                  <div key={g.id} className={gi > 0 ? 'pt-2 border-t border-black/5' : ''}>
                    <div className="flex justify-between gap-3">
                      <p className="font-bold text-primary min-w-0 break-words">{g.name}</p>
                      {groups.length > 1 && (
                        <span className="text-stone-500 text-[15px] shrink-0">
                          توصيل {perStoreFees[gi] === 0 ? 'مجانًا' : egp(perStoreFees[gi])}
                        </span>
                      )}
                    </div>
                    {g.items.map((i) => (
                      <div key={i.id} className="flex justify-between gap-3 text-[16px]">
                        <span className="min-w-0 break-words">
                          {i.qty} × {i.name}
                        </span>
                        <span className="shrink-0">{egp(i.price * i.qty)}</span>
                      </div>
                    ))}
                  </div>
                ))}
                {groups.length > 1 && (
                  <p className="text-stone-500 text-[15px]">
                    طلب واحد من {groups.length} متاجر: كل متجر بيجهز جزءه، وكابتن واحد بيجمعه ويوصلهولك في توصيلة واحدة.
                  </p>
                )}
                <div className="border-t border-black/5 pt-2 flex justify-between">
                  <span>سعر الطلب</span>
                  <span>{egp(subtotal)}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span>رسوم التوصيل</span>
                  <span className={fee === 0 ? 'text-primary font-bold' : ''}>{feeText}</span>
                </div>
                {groupStores.some((s) => s && deliveryType(s) === 'distance') && (
                  <p className="text-stone-500 text-[15px]">
                    رسوم التوصيل بتتحسب حسب المسافة من المتجر لموقعك
                    {groupStores
                      .filter((s) => s && deliveryType(s) === 'distance' && kmFor(s, place) != null)
                      .map((s) => ` · ${s.name}: ${kmFor(s, place).toFixed(1)} كم`)
                      .join('')}
                  </p>
                )}
                <div className="flex justify-between font-extrabold text-[19px] text-primary">
                  <span>الإجمالي</span>
                  <span className="text-[18px]">{egp(total)}</span>
                </div>
              </div>
            </div>

            {err && <p className="text-red-600 font-bold">{err}</p>}
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-black/5 bg-white px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between gap-3 text-[16px] mb-2">
            <span className="text-stone-500">
              الطلب {egp(subtotal)} · توصيل {feeText}
            </span>
            <span className="font-extrabold text-[18px] text-primary shrink-0">{egp(total)}</span>
          </div>
          {!place && <p className="text-center text-red-600 font-bold text-[15px] mb-2">حدد موقعك الأول</p>}
          <Btn className="w-full !min-h-[56px] text-[18px]" busy={busy} disabled={!me.user || notCustomer} onClick={confirm}>
            تأكيد الطلب · {egp(total)}
          </Btn>
        </div>
      </div>

      <Sheet open={mapOpen} onClose={() => setMapOpen(false)} title="حدد مكانك على الخريطة">
        <div>
          <div className="rounded-2xl overflow-hidden border border-black/5">
            <MapView
              center={pin ? [pin.lat, pin.lng] : place ? [place.lat, place.lng] : MATROUH_CENTER}
              zoom={pin || place ? 16 : 13}
              markers={pin ? [{ lat: pin.lat, lng: pin.lng }] : place ? [{ lat: place.lat, lng: place.lng }] : []}
              onMapClick={({ lat, lng }) => setPin({ lat, lng })}
              style={{ height: '320px', borderRadius: 0 }}
            />
          </div>
          <p className={`text-[15px] mt-2 ${pin ? 'text-primary font-bold' : 'text-stone-500'}`}>
            {pin ? 'تمام — اضغط تأكيد الموقع' : 'اضغط على مكانك بالظبط في الخريطة'}
          </p>
          <div className="flex gap-2 mt-3">
            <Btn className="flex-1" disabled={!pin} onClick={() => savePlace(pin)}>
              <Check className="w-5 h-5" />
              تأكيد الموقع
            </Btn>
            <Btn variant="soft" className="flex-1" onClick={() => setMapOpen(false)}>
              رجوع
            </Btn>
          </div>
        </div>
      </Sheet>
    </div>
  )
}