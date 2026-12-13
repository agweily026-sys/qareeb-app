import React, { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowRight, Search, Store as StoreIcon, SlidersHorizontal, ArrowDownUp,
  Plus, Minus, ShoppingBag, PackageOpen, ChevronLeft, CalendarClock,
} from 'lucide-react'
import { useLiveShared } from '../../lib/useLive'
import { maps } from '../../lib/maps'
import StoreCard from '../../components/StoreCard'
import BannerSlot from '../../components/BannerSlot'
import { Img, Empty, Spinner, Confirm } from '../../components/ui'
import {
  PAGE, useGovernorate, silentLocation, isStoreActive, fixedDeliveryFee,
  categoryMode, egp, useCart, cartStore, cartTotal, cartCount, useMultiStoreCart,
  storeSections, needsBooking, bookingPath, actionLabel,
} from '../../shared'
import { categoryPhoto, categoryPhotoFallbacks } from '../../categoryArt'

const SORTS = [
  { id: 'near', label: 'الأقرب ليّا' },
  { id: 'open', label: 'المفتوح الأول' },
  { id: 'fee', label: 'أقل رسوم توصيل' },
  { id: 'name', label: 'أبجدي' },
]

const FILTERS = [
  { id: 'open', label: 'مفتوح دلوقتي' },
  { id: 'free', label: 'توصيل مجاني' },
  { id: 'fixed', label: 'رسوم ثابتة' },
]

const ALL_SEC = '__all'

// قسم المتجر (المشويات، المشروبات…) اللي المنتج متسجل تحته
function sectionNameOf(product, store) {
  const secs = storeSections(store)
  const hit = secs.find((s) => s.id === product.section_id)
  return hit ? String(hit.name || '').trim() : ''
}

// صفحة القسم: بتدخل جوّه القسم نفسه.
// تابات: «المنتجات» (افتراضي) بكل منتجات المتاجر اللي في القسم، و«المتاجر» بقايمة المتاجر.
export default function CategoryPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: govs } = useLiveShared('governorates', { order: 'sort' })
  const { data: cats } = useLiveShared('categories', { order: 'sort' })
  const { data: stores, loading } = useLiveShared('stores')
  const { data: products, loading: pLoading } = useLiveShared('products')
  const [gov] = useGovernorate(govs)
  const cart = useCart()
  const multi = useMultiStoreCart()
  const [view, setView] = useState('products')
  const [q, setQ] = useState('')
  const [tags, setTags] = useState([])
  const [sort, setSort] = useState('near')
  const [pos, setPos] = useState(null)
  const [secFilter, setSecFilter] = useState(ALL_SEC)
  const [pending, setPending] = useState(null)

  useEffect(() => { silentLocation().then(setPos) }, [])

  const cat = cats.find((c) => c.id === id)
  const catById = useMemo(() => Object.fromEntries(cats.map((c) => [c.id, c])), [cats])

  // كل متاجر القسم المتاحة في المحافظة المختارة
  const rows = useMemo(() => {
    const base = (stores || [])
      .filter(isStoreActive)
      .filter((s) => !s.suspended && s.lat != null && s.lng != null && (s.address || '').trim())
      .filter((s) => s.category_id === id)
      .filter((s) => !gov || !s.governorate_id || s.governorate_id === gov.id)
      .filter((s) => (tags.includes('open') ? !!s.is_open : true))
      .filter((s) => (tags.includes('free') ? fixedDeliveryFee(s) === 0 : true))
      .filter((s) => (tags.includes('fixed') ? fixedDeliveryFee(s) != null : true))
      .map((s) => ({ s, d: pos ? maps.distance(pos.lat, pos.lng, s.lat, s.lng) : null }))

    const sorted = [...base]
    if (sort === 'near') sorted.sort((a, b) => (a.d != null && b.d != null ? a.d - b.d : (b.s.is_open ? 1 : 0) - (a.s.is_open ? 1 : 0)))
    else if (sort === 'open') sorted.sort((a, b) => (b.s.is_open ? 1 : 0) - (a.s.is_open ? 1 : 0))
    else if (sort === 'fee') sorted.sort((a, b) => (fixedDeliveryFee(a.s) ?? 9999) - (fixedDeliveryFee(b.s) ?? 9999))
    else sorted.sort((a, b) => (a.s.name || '').localeCompare(b.s.name || '', 'ar'))
    return sorted
  }, [stores, products, id, gov, tags, sort, pos])

  const term = q.trim()
  const visibleStores = useMemo(
    () => rows.filter(({ s }) => !term || (s.name || '').includes(term) || (s.description || '').includes(term)),
    [rows, term]
  )

  // أقسام المتاجر الموجودة في القسم ده (مشويات، مشروبات…) — فلترة بالاسم
  const sectionNames = useMemo(() => {
    const names = new Set()
    for (const { s } of rows) for (const sec of storeSections(s)) {
      const n = String(sec.name || '').trim()
      if (n) names.add(n)
    }
    return [...names]
  }, [rows])
  const wantedSec = sectionNames.includes(secFilter) ? secFilter : ALL_SEC

  // منتجات القسم مجمّعة على المتاجر اللي فيها منتجات مطابقة
  const productGroups = useMemo(() => {
    const all = products || []
    return rows
      .map(({ s, d }) => {
        const items = all
          .filter((p) => p.store_id === s.id)
          .filter((p) => wantedSec === ALL_SEC || sectionNameOf(p, s) === wantedSec)
          .filter((p) => !term
            || (p.name || '').includes(term)
            || (p.description || '').includes(term)
            || (s.name || '').includes(term))
          .sort((a, b) => (b.available ? 1 : 0) - (a.available ? 1 : 0))
        return { store: s, distance: d, items }
      })
      .filter((g) => g.items.length > 0)
  }, [rows, products, term, wantedSec])

  const productCount = productGroups.reduce((n, g) => n + g.items.length, 0)

  const toggle = (t) => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))

  const add = (store, p) => {
    if (!multi && cartStore.isOtherStore(store.id)) return setPending({ store, p })
    cartStore.add(store, p)
  }

  return (
    <div className={PAGE}>
      <div className="bg-primary text-white rounded-b-[32px] md:max-w-6xl md:mx-auto md:mt-6 md:rounded-[28px]">
        <div className="px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] md:pt-6 pb-5">
          <div className="flex items-center gap-2">
            <button onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))}
              className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center" aria-label="رجوع">
              <ArrowRight className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-[26px] leading-tight truncate">{cat ? `${cat.icon || ''} ${cat.name}` : 'القسم'}</h1>
              <p className="text-white/70 text-[15px]">
                {view === 'products'
                  ? `${productCount} منتج من ${productGroups.length} متجر`
                  : `${visibleStores.length} متجر`}
              </p>
            </div>
          </div>
          <div className="mt-4 relative">
            <Search className="w-5 h-5 absolute right-4 top-1/2 -translate-y-1/2 text-stone-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)}
              placeholder={view === 'products' ? `دوّر على منتج في ${cat?.name || 'القسم'}…` : `دوّر على متجر في ${cat?.name || 'القسم'}…`}
              className="w-full h-14 rounded-2xl bg-white text-[#17211c] pr-12 pl-4 outline-none text-[16px] shadow-lg" />
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 md:px-8 mt-5">
        {/* تابات: جوّه القسم نفسه / المتاجر */}
        <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-white border border-black/5 shadow-sm">
          <button onClick={() => setView('products')}
            className={`min-h-[48px] rounded-xl font-bold text-[16px] transition ${view === 'products' ? 'bg-primary text-white shadow' : 'text-primary hover:bg-secondary'}`}>
            المنتجات {productCount > 0 && <span className="opacity-80">({productCount})</span>}
          </button>
          <button onClick={() => setView('stores')}
            className={`min-h-[48px] rounded-xl font-bold text-[16px] transition ${view === 'stores' ? 'bg-primary text-white shadow' : 'text-primary hover:bg-secondary'}`}>
            المتاجر {rows.length > 0 && <span className="opacity-80">({rows.length})</span>}
          </button>
        </div>

        <BannerSlot placement="category" refId={id} />

        {/* أقسام المتاجر: مشويات، مشروبات… */}
        {view === 'products' && sectionNames.length > 1 && (
          <div className="mt-4">
            <p className="text-stone-500 font-bold text-[15px] mb-2">أقسام جوه القسم</p>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0">
              {[{ id: ALL_SEC, name: 'كل الأقسام' }, ...sectionNames.map((n) => ({ id: n, name: n }))].map((s) => (
                <button key={s.id} onClick={() => setSecFilter(s.id)}
                  className={`shrink-0 min-h-[42px] px-3.5 rounded-full font-bold text-[15px] transition ${wantedSec === s.id ? 'bg-primary text-white' : 'bg-white border border-black/10 text-stone-700 hover:border-primary/40'}`}>
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 mt-4">
          <span className="inline-flex items-center gap-1.5 text-stone-500 font-bold text-[15px]"><SlidersHorizontal className="w-4 h-4" />فلترة</span>
          {FILTERS.map((f) => (
            <button key={f.id} onClick={() => toggle(f.id)}
              className={`min-h-[42px] px-3.5 rounded-full font-bold text-[15px] transition ${tags.includes(f.id) ? 'bg-primary text-white' : 'bg-secondary text-primary hover:bg-[#e8ece9]'}`}>
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className="inline-flex items-center gap-1.5 text-stone-500 font-bold text-[15px]"><ArrowDownUp className="w-4 h-4" />ترتيب</span>
          {SORTS.map((s) => (
            <button key={s.id} onClick={() => setSort(s.id)}
              className={`min-h-[42px] px-3.5 rounded-full font-bold text-[15px] transition ${sort === s.id ? 'bg-primary text-white' : 'bg-white border border-black/10 text-stone-700 hover:border-primary/40'}`}>
              {s.label}
            </button>
          ))}
        </div>

        {/* ===== المنتجات ===== */}
        {view === 'products' ? (
          <section className="mt-5">
            {loading || pLoading ? (
              <div className="py-14 flex justify-center"><Spinner className="w-8 h-8" /></div>
            ) : productGroups.length === 0 ? (
              <Empty icon={PackageOpen} title="مفيش منتجات هنا"
                text={term || tags.length || wantedSec !== ALL_SEC ? 'جرّب كلمة تانية أو شيل الفلاتر' : 'المتاجر هتنشر منتجاتها في القسم ده قريب'}>
                <button onClick={() => nav('/')} className="text-primary font-bold underline">رجوع للرئيسية</button>
              </Empty>
            ) : (
              <div className="space-y-7">
                {productGroups.map((g) => {
                  const storeCat = catById[g.store.category_id]
                  const mode = categoryMode(storeCat)
                  const closed = !g.store.is_open || !!g.store.is_demo
                  return (
                    <div key={g.store.id}>
                      <div className="flex items-center gap-2.5 mb-2.5">
                        <Img
                          src={g.store.logo || categoryPhoto(storeCat)}
                          fallbackSrc={g.store.logo ? categoryPhoto(storeCat) : categoryPhotoFallbacks(storeCat)}
                          emoji={g.store.logo ? undefined : storeCat?.icon}
                          label={g.store.name}
                          className="w-11 h-11 rounded-xl shrink-0 bg-white"
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display font-extrabold text-[18px] text-primary truncate">{g.store.name}</h3>
                          <p className="text-stone-500 text-[14px] font-semibold">
                            {g.store.is_demo ? 'متجر تجريبي' : closed ? 'مقفول دلوقتي' : 'مفتوح'} · {g.items.length} منتج
                          </p>
                        </div>
                        <Link to={`/store/${g.store.id}`}
                          className="shrink-0 inline-flex items-center gap-1 min-h-[40px] px-3 rounded-xl bg-secondary text-primary font-bold text-[15px] hover:bg-[#e8ece9]">
                          المتجر <ChevronLeft className="w-4 h-4" />
                        </Link>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {g.items.map((p) => {
                          const secName = sectionNameOf(p, g.store)
                          const unavailable = !p.available
                          const qty = cartStore.qty(p.id)
                          const canAdd = !unavailable && !closed && mode !== 'booking'
                          return (
                            <div key={p.id} className={`card p-3 flex gap-3 ${unavailable ? 'opacity-55' : ''}`}>
                              <Img src={p.image} alt={p.name} label={p.name} className="w-[84px] h-[84px] rounded-2xl shrink-0" />
                              <div className="flex-1 min-w-0 flex flex-col">
                                <h4 className="font-bold text-[16px] leading-snug line-clamp-2">{p.name}</h4>
                                {secName && <span className="text-[13px] font-bold text-stone-400 mt-0.5">{secName}</span>}
                                <div className="mt-auto pt-2 flex items-end justify-between gap-2">
                                  <div>
                                    <div className="font-display font-extrabold text-primary text-[17px]">{egp(p.price)}</div>
                                    {Number(p.old_price) > Number(p.price) && (
                                      <div className="text-stone-400 line-through text-[15px]">{egp(p.old_price)}</div>
                                    )}
                                  </div>
                                  {mode === 'booking' ? (
                                    <Link to={bookingPath(g.store, p)}
                                      className="min-h-[40px] px-3 rounded-xl bg-secondary text-primary font-bold text-[15px] inline-flex items-center gap-1">
                                      <CalendarClock className="w-4 h-4" />{actionLabel(p.action_label) || 'احجز'}
                                    </Link>
                                  ) : unavailable ? (
                                    <span className="text-[15px] font-bold text-stone-500 bg-white rounded-full px-3 py-1.5">غير متاح</span>
                                  ) : needsBooking(p) && !g.store.is_demo ? (
                                    <Link to={bookingPath(g.store, p)}
                                      className="h-11 rounded-2xl bg-primary text-white flex items-center justify-center gap-1 shadow-md px-3 font-bold text-[15px] max-w-[150px]"
                                      aria-label={actionLabel(p.action_label)}>
                                      <CalendarClock className="w-4 h-4 shrink-0" /><span className="truncate">{actionLabel(p.action_label)}</span>
                                    </Link>
                                  ) : !canAdd ? null : qty === 0 ? (
                                    <button onClick={() => add(g.store, p)}
                                      className={`h-11 rounded-2xl bg-primary text-white flex items-center justify-center gap-1 shadow-md active:scale-95 ${p.action_label ? 'px-3 font-bold text-[15px] max-w-[150px]' : 'w-11'}`} aria-label={actionLabel(p.action_label) || 'إضافة'}>
                                      <Plus className="w-5 h-5 shrink-0" />{p.action_label && <span className="truncate">{actionLabel(p.action_label)}</span>}
                                    </button>
                                  ) : (
                                    <div className="flex items-center gap-1 bg-white rounded-2xl p-1">
                                      <button onClick={() => cartStore.setQty(p.id, qty + 1)} className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center" aria-label="زيادة"><Plus className="w-4 h-4" /></button>
                                      <span className="w-6 text-center font-bold text-[16px]">{qty}</span>
                                      <button onClick={() => cartStore.setQty(p.id, qty - 1)} className="w-9 h-9 rounded-xl bg-secondary text-primary flex items-center justify-center" aria-label="نقص"><Minus className="w-4 h-4" /></button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        ) : (
          /* ===== المتاجر ===== */
          <section className="mt-5">
            {loading ? (
              <div className="py-14 flex justify-center"><Spinner className="w-8 h-8" /></div>
            ) : visibleStores.length === 0 ? (
              <Empty icon={StoreIcon} title="مفيش متاجر هنا"
                text={term || tags.length ? 'جرّب كلمة تانية أو شيل الفلاتر' : 'المتاجر هتظهر هنا أول ما تنضم للقسم ده'}>
                <Link to="/" className="text-primary font-bold underline">رجوع للرئيسية</Link>
              </Empty>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {visibleStores.map(({ s, d }, i) => (
                  <StoreCard key={s.id} store={s} category={catById[s.category_id]} distance={d} delay={Math.min(i, 8) * 50} />
                ))}
              </div>
            )}
          </section>
        )}

        <div className="h-[110px]" aria-hidden="true" />
      </div>

      {cart.items.length > 0 && (
        <div className="fixed bottom-[calc(68px+env(safe-area-inset-bottom,0px))] md:bottom-6 left-0 right-0 z-20 px-4 flex justify-center">
          <Link to="/cart" className="w-full max-w-md min-h-[56px] rounded-2xl bg-primary text-white px-5 flex items-center justify-between font-bold shadow-xl rise">
            <span className="flex items-center gap-2"><ShoppingBag className="w-5 h-5" />عرض السلة ({cartCount(cart)})</span>
            <span>{egp(cartTotal(cart))}</span>
          </Link>
        </div>
      )}

      <Confirm open={!!pending} title="السلة فيها متجر تاني"
        text={pending ? `سلتك فيها منتجات من «${cartStore.otherStoreNames(pending.store.id).join('، ')}». تحب تفضّيها وتبدأ من «${pending.store.name}»؟` : ''}
        confirmText="فضّي السلة وابدأ" danger
        onClose={() => setPending(null)}
        onConfirm={() => { cartStore.clear(); cartStore.add(pending.store, pending.p); setPending(null) }} />
    </div>
  )
}
