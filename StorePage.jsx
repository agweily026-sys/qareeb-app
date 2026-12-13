import React, { useEffect, useState } from 'react'
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom'
import BannerSlot from '../../components/BannerSlot'
import { ArrowRight, Phone, MapPin, Plus, Minus, Clock, ShoppingBag, PackageOpen, Bike, CalendarClock, Pill } from 'lucide-react'
import { useLiveShared } from '../../lib/useLive'
import { Img, Confirm, Empty, PageLoader, Btn } from '../../components/ui'
import PharmacyRequest from '../../components/PharmacyRequest'
import { PAGE, egp, useCart, cartStore, cartTotal, cartCount, deliveryLabel, categoryMode, isStoreActive, subEndDate, dateOnly, useMultiStoreCart, storeSections, groupBySections, needsBooking, bookingPath, actionLabel } from '../../shared'
import { categoryPhoto, categoryPhotoFallbacks } from '../../categoryArt'

export default function StorePage() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: stores, loading } = useLiveShared('stores')
  const { data: products, loading: pLoading } = useLiveShared('products', { filters: { store_id: id } })
  const { data: cats } = useLiveShared('categories')
  const { data: zones } = useLiveShared('zones')
  const { data: districts } = useLiveShared('districts', { order: 'name' })
  const cart = useCart()
  const multi = useMultiStoreCart()
  const [pending, setPending] = useState(null)
  const [activeSec, setActiveSec] = useState('')
  const goSection = (sid) => {
    setActiveSec(sid)
    document.getElementById('sec-' + sid)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  // زرار بانر بيودي لمنتج أو عرض معيّن ← ننزل لحد المنتج ده
  const [params] = useSearchParams()
  const focusId = params.get('p') || ''
  useEffect(() => {
    if (!focusId || pLoading) return
    const t = setTimeout(() => document.getElementById('prod-' + focusId)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250)
    return () => clearTimeout(t)
  }, [focusId, pLoading])

  const store = stores.find((s) => s.id === id)
  if (loading) return <PageLoader />
  if (!store || store.suspended || !isStoreActive(store)) {
    return (
      <div className={PAGE}>
        <Empty icon={PackageOpen} title="المتجر ده مش متاح" text={store?.is_private && !isStoreActive(store) ? 'الاشتراك بتاع المتجر ده خلص، فمش ظاهر للعملاء دلوقتي.' : 'ممكن يكون اتقفل أو اتشال'}>
          <Link to="/" className="text-primary font-bold underline">رجوع للرئيسية</Link>
        </Empty>
      </div>
    )
  }
  const cat = cats.find((c) => c.id === store.category_id)
  const mode = categoryMode(cat)
  const demo = !!store.is_demo
  const closed = !store.is_open || demo
  const sorted = [...products].sort((a, b) => (b.available ? 1 : 0) - (a.available ? 1 : 0))
  const inThisCart = cart.items.some((i) => i.storeId === store.id)
  const sections = storeSections(store)
  const groups = groupBySections(sorted, sections)
  const showSections = sections.length > 0 && groups.length > 0

  const add = (p) => {
    if (!multi && cartStore.isOtherStore(store.id)) return setPending(p)
    cartStore.add(store, p)
  }

  return (
    <div className={PAGE}>
      <div className="bg-primary text-white md:rounded-b-[32px] md:max-w-6xl md:mx-auto">
        <div className="max-w-6xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-6">
          <button onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center" aria-label="رجوع">
            <ArrowRight className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-4 mt-3">
            <Img
              src={store.logo || categoryPhoto(cat)}
              fallbackSrc={store.logo ? categoryPhoto(cat) : categoryPhotoFallbacks(cat)}
              emoji={store.logo ? undefined : cat?.icon}
              label={store.name}
              className="w-20 h-20 rounded-3xl shrink-0 ring-4 ring-white/15"
            />
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-[26px] leading-tight break-words">{store.name}</h1>
              {cat && <p className="text-white/75">{cat.icon} {cat.name}</p>}
            </div>
          </div>
          {store.description && <p className="mt-3 text-white/85 leading-relaxed break-words">{store.description}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {store.phone && (
              <a href={`tel:${store.phone}`} className="min-h-[44px] px-4 rounded-full bg-white text-primary font-bold inline-flex items-center gap-2">
                <Phone className="w-4 h-4" /><span dir="ltr">{store.phone}</span>
              </a>
            )}
            <span className={`min-h-[44px] px-4 rounded-full font-bold inline-flex items-center gap-2 ${closed ? 'bg-white/10 text-white/80' : 'bg-white/15'}`}>
              <Clock className="w-4 h-4" />{demo ? 'متجر تجريبي' : closed ? `مقفول${store.closed_note ? ` · ${store.closed_note}` : ''}` : 'مفتوح الآن'}
            </span>
            {mode === 'booking' ? (
              <span className="min-h-[44px] px-4 rounded-full bg-white/15 font-bold inline-flex items-center gap-2">
                <CalendarClock className="w-4 h-4" />حجز موعد · التأكيد تليفونيًا
              </span>
            ) : mode === 'pharmacy' ? (
              <span className="min-h-[44px] px-4 rounded-full bg-white/15 font-bold inline-flex items-center gap-2">
                <Pill className="w-4 h-4" />طلب دواء بالروشتة
              </span>
            ) : (
              <span className="min-h-[44px] px-4 rounded-full bg-white/15 font-bold inline-flex items-center gap-2">
                <Bike className="w-4 h-4" />{deliveryLabel(store, zones) === 'مجانًا' ? 'توصيل مجاني' : `التوصيل ${deliveryLabel(store, zones)}`}
              </span>
            )}
            {store.is_private && isStoreActive(store) && (
              <span className="min-h-[44px] px-4 rounded-full bg-white/10 font-bold inline-flex items-center gap-2 text-white/80">متجر مشترك</span>
            )}
          </div>
          {store.address && <p className="mt-3 text-white/70 text-[16px] flex gap-1.5"><MapPin className="w-4 h-4 mt-1 shrink-0" /><span className="break-words">{store.address}</span></p>}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 md:px-8 mt-5">
        <div className="-mt-6 mb-5">
          <BannerSlot placement="store" refId={store.id}
            bottomClass={inThisCart ? 'bottom-[calc(140px+env(safe-area-inset-bottom,0px))] md:bottom-24' : undefined} />
        </div>
        {demo ? (
          <div className="rounded-2xl bg-amber-50 text-amber-900 p-4 mb-4 font-semibold leading-relaxed">
            ده متجر تجريبي للعرض بس — الأسعار تقريبية ومينفعش تطلب منه.
          </div>
        ) : closed && (
          <div className="rounded-2xl bg-stone-100 text-stone-700 p-4 mb-4 font-semibold">
            المتجر مقفول دلوقتي ومينفعش تطلب منه. {store.closed_note}
          </div>
        )}

        {/* حجز موعد: مفيش سلة ولا زرار إضافة */}
        {mode === 'booking' ? (
          <div className="space-y-4">
            <div className="card p-5">
              <div className="flex items-start gap-3">
                <span className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0"><CalendarClock className="w-6 h-6 text-primary" /></span>
                <div className="min-w-0">
                  <p className="font-display font-extrabold text-[20px] text-primary">طلب حجز موعد</p>
                  <p className="text-stone-500 text-[16px] leading-relaxed mt-1">
                    اكتب اسمك ورقم تليفونك وسبب الزيارة واليوم اللي يناسبك، و{store.name} هيتصل بيك لتأكيد الميعاد.
                    الحجز مش بيتأكد أوتوماتيك من التطبيق.
                  </p>
                </div>
              </div>
              <Btn className="w-full mt-4 !min-h-[56px] text-[18px]" disabled={demo} onClick={() => nav(`/book/${store.category_id}/${store.id}`)}>
                <CalendarClock className="w-5 h-5" />طلب حجز موعد
              </Btn>
            </div>
            {sorted.length > 0 && (
              <div className="card p-4">
                <p className="font-bold text-[17px] text-primary mb-2">الخدمات والأسعار</p>
                <div className="space-y-4">
                  {groups.map((g) => (
                    <div key={g.id}>
                      {showSections && <p className="font-bold text-[16px] text-stone-700 mb-2">{g.name}</p>}
                      <div className="space-y-2">
                        {g.items.map((p) => (
                          <div key={p.id} className="flex justify-between gap-3 text-[16px] border-b border-black/5 pb-2 last:border-0 last:pb-0">
                            <span className="min-w-0 break-words">{p.name}{p.description ? <span className="block text-stone-500 text-[15px]">{p.description}</span> : null}</span>
                            <span className="shrink-0 flex flex-col items-end gap-1">
                              <span className="font-bold text-primary">{egp(p.price)}</span>
                              {p.action_label && !demo && p.available !== false && (
                                <button onClick={() => nav(bookingPath(store, p))}
                                  className="min-h-[40px] px-3 rounded-xl bg-secondary text-primary font-bold text-[15px] inline-flex items-center gap-1 active:scale-95">
                                  <CalendarClock className="w-4 h-4" />{actionLabel(p.action_label)}
                                </button>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-stone-500 text-[15px] mt-2">الأسعار للاسترشاد، والسعر النهائي بيتأكد في المكالمة.</p>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* صيدلية: طلب دواء بالروشتة */}
            {mode === 'pharmacy' && !demo && (
              <div className="mb-5">
                <PharmacyRequest stores={[]} presetStore={store} districts={districts} zones={zones} />
              </div>
            )}

            <h2 className="font-display font-extrabold text-[22px] text-primary mb-3">{mode === 'pharmacy' ? 'منتجات الصيدلية' : 'المنتجات'}</h2>
            {pLoading ? null : sorted.length === 0 ? (
              <Empty icon={PackageOpen} title="لسه مفيش منتجات" text="المتجر لسه مضافش منتجاته" />
            ) : (
              <>
              {showSections && (
                <div className="sticky top-0 z-10 -mx-4 md:mx-0 px-4 md:px-0 py-2 mb-3 bg-[rgb(var(--color-bg)/0.95)] backdrop-blur pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] md:pt-2">
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {groups.map((g) => (
                      <button key={g.id} onClick={() => goSection(g.id)}
                        className={`shrink-0 min-h-[44px] px-4 rounded-full font-bold text-[16px] transition ${activeSec === g.id ? 'bg-primary text-white' : 'bg-white text-primary hover:bg-secondary'}`}>
                        {g.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-6">
              {groups.map((g) => (
              <section key={g.id} id={'sec-' + g.id} className="scroll-mt-[calc(env(safe-area-inset-top,0px)+5rem)]">
                {showSections && <h3 className="font-display font-extrabold text-[19px] text-stone-800 mb-3">{g.name} <span className="text-stone-400 text-[15px] font-bold">({g.items.length})</span></h3>}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {g.items.map((p) => {
                  const q = cartStore.qty(p.id)
                  const unavailable = !p.available
                  return (
                    <div key={p.id} id={'prod-' + p.id} className={`card p-3 flex gap-3 ${unavailable ? 'opacity-55' : ''} ${focusId === p.id ? 'ring-2 ring-primary' : ''}`}>
                      <Img src={p.image} alt={p.name} label={p.name} className="w-24 h-24 rounded-2xl shrink-0" />
                      <div className="flex-1 min-w-0 flex flex-col">
                        <h3 className="font-bold text-[17px] leading-snug break-words">{p.name}</h3>
                        {p.description && <p className="text-stone-500 text-[16px] line-clamp-2">{p.description}</p>}
                        <div className="mt-auto pt-2 flex items-end justify-between gap-2">
                          <div>
                            <div className="font-display font-extrabold text-primary text-[18px]">{egp(p.price)}</div>
                            {Number(p.old_price) > Number(p.price) && <div className="text-stone-400 line-through text-[16px]">{egp(p.old_price)}</div>}
                          </div>
                          {unavailable ? (
                            <span className="text-[16px] font-bold text-stone-500 bg-white rounded-full px-3 py-1.5">غير متاح</span>
                          ) : needsBooking(p) && !demo ? (
                            <button onClick={() => nav(bookingPath(store, p))}
                              className="h-11 rounded-2xl bg-primary text-white flex items-center justify-center gap-1 shadow-md active:scale-95 px-3 font-bold text-[15px] max-w-[150px]"
                              aria-label={actionLabel(p.action_label)}>
                              <CalendarClock className="w-4 h-4 shrink-0" /><span className="truncate">{actionLabel(p.action_label)}</span>
                            </button>
                          ) : closed ? null : q === 0 ? (
                            <button onClick={() => add(p)} className={`h-11 rounded-2xl bg-primary text-white flex items-center justify-center gap-1 shadow-md active:scale-95 ${p.action_label ? 'px-3 font-bold text-[15px] max-w-[150px]' : 'w-11'}`} aria-label={actionLabel(p.action_label) || 'إضافة'}>
                              <Plus className="w-5 h-5 shrink-0" />{p.action_label && <span className="truncate">{actionLabel(p.action_label)}</span>}
                            </button>
                          ) : (
                            <div className="flex items-center gap-1 bg-white rounded-2xl p-1">
                              <button onClick={() => cartStore.setQty(p.id, q + 1)} className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center" aria-label="زيادة"><Plus className="w-4 h-4" /></button>
                              <span className="w-7 text-center font-bold text-[17px]">{q}</span>
                              <button onClick={() => cartStore.setQty(p.id, q - 1)} className="w-10 h-10 rounded-xl bg-secondary text-primary flex items-center justify-center" aria-label="نقص"><Minus className="w-4 h-4" /></button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
              </section>
              ))}
              </div>
              </>
            )}
          </>
        )}
        {/* مسافة فاضية في آخر المتجر عشان شريط السلة ميغطيش آخر منتج */}
        <div className="h-[120px]" aria-hidden="true" />
      </div>

      {inThisCart && !closed && mode !== 'booking' && (
        <div className="fixed bottom-[calc(68px+env(safe-area-inset-bottom,0px))] md:bottom-6 left-0 right-0 z-20 px-4 flex justify-center">
          <Link to="/cart" className="w-full max-w-md min-h-[56px] rounded-2xl bg-primary text-white px-5 flex items-center justify-between font-bold shadow-xl rise">
            <span className="flex items-center gap-2"><ShoppingBag className="w-5 h-5" />عرض السلة ({cartCount(cart)})</span>
            <span>{egp(cartTotal(cart))}</span>
          </Link>
        </div>
      )}

      <Confirm open={!!pending} title="السلة فيها متجر تاني"
        text={`سلتك فيها منتجات من «${cartStore.otherStoreNames(store.id).join('، ')}». تحب تفضّيها وتبدأ من «${store.name}»؟`}
        confirmText="فضّي السلة وابدأ" danger
        onClose={() => setPending(null)}
        onConfirm={() => { cartStore.clear(); cartStore.add(store, pending); setPending(null) }} />
    </div>
  )
}
