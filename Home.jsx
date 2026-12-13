import React, { useEffect, useMemo, useState } from 'react'
import { Search, ChevronDown, Check, Store } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useLiveShared } from '../../lib/useLive'
import { maps } from '../../lib/maps'
import StoreCard from '../../components/StoreCard'
import { Img, Sheet, Empty, Spinner, Btn, BrandLogo } from '../../components/ui'
import { PAGE, useGovernorate, silentLocation, categoryMode, isStoreActive, useBrand } from '../../shared'
import BannerSlot from '../../components/BannerSlot'
import { categoryPhoto, categoryPhotoFallbacks, CATEGORY_CREDITS } from '../../categoryArt'

function isExternal(link) { return /^https?:\/\//i.test(link || '') }

export default function Home() {
  const nav = useNavigate()
  const { data: govs } = useLiveShared('governorates', { order: 'sort' })
  const { data: cats } = useLiveShared('categories', { order: 'sort' })
  const { data: ctas } = useLiveShared('ctas', { order: 'sort' })
  const { data: stores, loading } = useLiveShared('stores')
  const [gov, chooseGov] = useGovernorate(govs)
  const [govOpen, setGovOpen] = useState(false)
  const [q, setQ] = useState('')
  const [pos, setPos] = useState(null)
  const cat = ''
  const brand = useBrand()

  useEffect(() => { silentLocation().then(setPos) }, [])

  const activeCats = cats.filter((c) => c.is_active)
  const catById = useMemo(() => Object.fromEntries(cats.map((c) => [c.id, c])), [cats])
  // المتاجر الخاصة بتختفي لوحدها أول ما الاشتراك أو التجربة تخلص
  const visibleStores = useMemo(() => stores.filter(isStoreActive), [stores])

  const list = useMemo(() => {
    const term = q.trim()
    return visibleStores
      .filter((s) => gov && s.governorate_id === gov.id)
      .filter((s) => !s.suspended && s.lat != null && s.lng != null && (s.address || '').trim())
      .filter((s) => !cat || s.category_id === cat)
      .filter((s) => !term || (s.name || '').includes(term) || (s.description || '').includes(term))
      .map((s) => ({ s, d: pos ? maps.distance(pos.lat, pos.lng, s.lat, s.lng) : null }))
      .sort((a, b) => {
        if (a.d != null && b.d != null) return a.d - b.d
        return (b.s.is_open ? 1 : 0) - (a.s.is_open ? 1 : 0)
      })
  }, [visibleStores, gov, cat, q, pos])

  const activeCtas = ctas.filter((c) => c.is_active && c.text)

  return (
    <div className={PAGE}>
      {/* Hero */}
      <div className="bg-primary text-white rounded-b-[36px] md:rounded-[32px] md:max-w-6xl md:mx-auto md:mt-6 relative overflow-hidden">
        <div className="absolute -left-16 -top-16 w-64 h-64 rounded-full bg-white/5" />
        <div className="absolute left-24 top-24 w-40 h-40 rounded-full bg-white/5" />
        <div className="relative px-5 md:px-10 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] md:pt-8 pb-7">
          <div className="flex items-start justify-between gap-3">
            <div className="md:hidden flex items-center gap-3 min-w-0">
              <BrandLogo className="w-12 h-12" />
              <div className="min-w-0">
                <div className="font-display font-extrabold text-[34px] leading-none truncate">{brand.name}</div>
                {brand.tagline && <div className="text-white/75 mt-1.5 text-[16px]">{brand.tagline}</div>}
              </div>
            </div>
            <div className="hidden md:block font-display font-extrabold text-3xl">أهلاً بيك في {brand.name}</div>
            <button onClick={() => setGovOpen(true)} className="shrink-0 min-h-[44px] px-3.5 rounded-full bg-white/12 bg-white/10 hover:bg-white/20 flex items-center gap-1.5 font-bold text-[16px]">
              {gov ? gov.name_ar : '…'} <ChevronDown className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-5 relative">
            <Search className="w-5 h-5 absolute right-4 top-1/2 -translate-y-1/2 text-stone-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر على مطعم أو متجر…"
              className="w-full h-14 rounded-2xl bg-white text-[#17211c] pr-12 pl-4 outline-none text-[16px] shadow-lg" />
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 md:px-8">
        {/* Categories */}
        {activeCats.length > 0 && (
          <section className="mt-6">
            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-x-2 gap-y-4">
              {activeCats.map((c, i) => {
                return (
                  <button key={c.id} onClick={() => nav('/category/' + c.id)} className="flex flex-col items-center gap-1.5 rise" style={{ animationDelay: `${i * 40}ms` }}>
                    <span className="relative w-[68px] h-[68px] rounded-[22px] overflow-hidden bg-white transition ring-1 ring-black/5 shadow-[0_12px_24px_-18px_rgba(15,81,50,.8)] hover:scale-105">
                      <Img
                        src={categoryPhoto(c)}
                        fallbackSrc={categoryPhotoFallbacks(c)}
                        emoji={c.icon}
                        alt={c.name}
                        label={c.name}
                        eager={i < 5}
                        className="w-full h-full"
                      />
                      <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-black/10" />
                    </span>
                    <span className="text-[16px] font-bold leading-tight text-center text-stone-700">{c.name}</span>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* البانرات: الإدارة بتحدد مكان وطريقة عرض كل بانر */}
        <BannerSlot placement="home" />

        {/* Call to actions */}
        {activeCtas.length > 0 && (
          <section className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeCtas.map((c) => (
              <a key={c.id} href={c.link || '#'} target={isExternal(c.link) ? '_blank' : undefined} rel="noreferrer"
                className="min-h-[56px] rounded-2xl px-5 flex items-center justify-center text-white font-bold text-[17px] text-center shadow-md transition hover:brightness-110 active:scale-[.98]"
                style={{ background: c.color || '#0F5132' }}>
                {c.text}
              </a>
            ))}
          </section>
        )}

        {/* Stores */}
        <section className="mt-8">
          <div className="flex items-end justify-between mb-3">
            <h2 className="font-display font-extrabold text-[22px] text-primary">
              {cat ? catById[cat]?.name : 'المتاجر'}
            </h2>
            <span className="text-stone-500 text-[16px]">{pos ? 'الأقرب ليك الأول' : ''}</span>
          </div>
          {loading ? (
            <div className="py-12 flex justify-center"><Spinner className="w-8 h-8" /></div>
          ) : list.length === 0 ? (
            <Empty icon={Store} title={q || cat ? 'مفيش نتايج' : 'لسه مفيش متاجر هنا'} text={q || cat ? 'جرّب كلمة تانية أو فئة تانية' : `المتاجر هتظهر هنا أول ما تنضم إلى ${brand.name}`} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {list.map(({ s, d }, i) => <StoreCard key={s.id} store={s} category={catById[s.category_id]} distance={d} delay={Math.min(i, 8) * 50} />)}
            </div>
          )}
        </section>

        <p className="text-[13px] text-stone-400 mt-9 mb-1 leading-relaxed text-center">
          {CATEGORY_CREDITS}
        </p>
      </div>

      <Sheet open={govOpen} onClose={() => setGovOpen(false)} title="اختار المحافظة">
        <div className="space-y-2">
          {govs.map((g) => {
            const on = gov?.id === g.id
            return (
              <button key={g.id} disabled={!g.is_active} onClick={() => { chooseGov(g.id); setGovOpen(false) }}
                className={`w-full min-h-[56px] rounded-2xl px-4 flex items-center justify-between text-right ${on ? 'bg-primary text-white' : g.is_active ? 'bg-secondary hover:bg-[#e8ece9]' : 'bg-white border border-black/5 text-stone-400'}`}>
                <span className="font-bold text-[17px]">{g.name_ar}</span>
                {on ? <Check className="w-5 h-5" /> : !g.is_active && <span className="text-[13px] font-bold bg-stone-100 rounded-full px-2.5 py-1">قريبًا</span>}
              </button>
            )
          })}
        </div>
      </Sheet>
    </div>
  )
}
