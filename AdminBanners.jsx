import React, { useState } from 'react'
import { Plus, Pencil, Trash2, GripVertical, ChevronUp, ChevronDown, CalendarClock } from 'lucide-react'
import { db } from '../../lib/db'
import { useLiveShared } from '../../lib/useLive'
import { useReorder } from '../../lib/useReorder'
import { Btn, Img, Sheet, Confirm, Field, Toggle, ImageUpload, Empty, PageLoader, toast } from '../../components/ui'
import { errText, useBannerSettings, fmtDate } from '../../shared'
import { BANNER_PLACES, BANNER_DISPLAYS, BANNER_FREQS, BANNER_TARGETS, bannerDisplay, bannerTarget, bannerLive } from '../../components/BannerSlot'

const label = (list, id) => list.find((x) => x.id === id)?.label || ''

export default function AdminBanners() {
  const { data, loading } = useLiveShared('banners', { order: 'sort' })
  const { data: cats } = useLiveShared('categories', { order: 'sort' })
  const { data: stores } = useLiveShared('stores', { order: 'name' })
  const { data: products } = useLiveShared('products')
  const { mode: legacyMode } = useBannerSettings()
  const [edit, setEdit] = useState(null)
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)

  const sorted = [...(data || [])].sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0))
  // الترتيب بيتحفظ للكل: بانر 1، بانر 2، بانر 3...
  const persist = async (keys) => {
    try {
      const ops = keys.map((id, i) => ({ id, sort: i + 1 })).filter(({ id, sort }) => Number(sorted.find((b) => b.id === id)?.sort) !== sort)
      for (let i = 0; i < ops.length; i += 20) {
        await db.batch(ops.slice(i, i + 20).map((o) => ({ action: 'updateShared', collection: 'banners', id: o.id, data: { sort: o.sort } })))
      }
      if (ops.length) toast('اتحفظ الترتيب ✓')
    } catch (e) { toast(errText(e)) }
  }
  const { items, itemProps, handleProps, move, dragging, over } = useReorder(sorted, { getKey: (b) => b.id, onChange: persist })

  const storeName = (id) => (stores || []).find((s) => s.id === id)?.name || ''
  const catName = (id) => (cats || []).find((c) => c.id === id)?.name || ''
  const placeText = (b) => {
    const p = b.placement || 'home'
    const name = p === 'category' ? catName(b.placement_ref) : p === 'store' ? storeName(b.placement_ref) : ''
    return `${label(BANNER_PLACES, p)}${p === 'category' || p === 'store' ? ` · ${name || 'الكل'}` : ''}`
  }

  const save = async (vals) => {
    setBusy(true)
    try {
      // الحقول القديمة بتتشال عشان الإعدادات الجديدة هي اللي تشتغل
      const d = { ...vals, button_category: '', button_store: '', button_link: '' }
      if (edit?.id) await db.updateShared('banners', edit.id, d)
      else await db.insertShared('banners', { ...d, sort: d.sort ?? sorted.length + 1 }, undefined, { visibleTo: 'public' })
      setEdit(null); toast('تم الحفظ ✓')
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  const toggleActive = async (b) => {
    try { await db.updateShared('banners', b.id, { is_active: !b.is_active }) } catch (e) { toast(errText(e)) }
  }
  const remove = async () => {
    setBusy(true)
    try { await db.deleteShared('banners', del.id); setDel(null); toast('تم الحذف') } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h1 className="font-display font-extrabold text-[26px] text-primary">البانرات</h1>
        <Btn onClick={() => setEdit({})}><Plus className="w-5 h-5" />إضافة</Btn>
      </div>
      <p className="text-stone-500 mb-4">رتّب البانرات بالسحب من المقبض أو بالأسهم. كل بانر ليه مكانه وطريقة عرضه ووقته وعدد مرات ظهوره.</p>
      {loading ? <PageLoader /> : items.length === 0 ? <Empty title="لسه مفيش بانرات" text="ضيف أول بانر (مقاسه العرض ضعف الطول 2:1)" /> : (
        <div className="space-y-3">
          {items.map((b, i) => {
            const t = bannerTarget(b)
            const live = bannerLive(b)
            return (
              <div key={b.id} {...itemProps(b)}
                className={`card p-3 flex items-center gap-3 transition ${b.is_active === false ? 'opacity-60' : ''} ${dragging === b.id ? 'opacity-50' : ''} ${over === b.id ? 'ring-2 ring-primary' : ''}`}>
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <button onClick={() => move(b, -1)} disabled={i === 0} className="w-9 h-9 rounded-lg bg-white flex items-center justify-center disabled:opacity-30" aria-label="لفوق"><ChevronUp className="w-4 h-4" /></button>
                  <span {...handleProps(b)} className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-stone-400" aria-label="اسحب للترتيب"><GripVertical className="w-5 h-5" /></span>
                  <button onClick={() => move(b, 1)} disabled={i === items.length - 1} className="w-9 h-9 rounded-lg bg-white flex items-center justify-center disabled:opacity-30" aria-label="لتحت"><ChevronDown className="w-4 h-4" /></button>
                </div>
                <Img src={b.image} className="w-28 sm:w-36 aspect-[2/1] rounded-xl shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[17px] truncate">بانر {i + 1}{b.title ? ` · ${b.title}` : ''}</p>
                  <p className="text-stone-500 text-[14px] leading-snug">{placeText(b)} · {label(BANNER_DISPLAYS, bannerDisplay(b, legacyMode))}</p>
                  <p className="text-stone-500 text-[14px] leading-snug">{label(BANNER_FREQS, b.frequency || 'every_open')}{t && b.button_text ? ` · زرار: ${b.button_text}` : ' · من غير زرار'}</p>
                  {(b.start_at || b.end_at) && (
                    <p className={`text-[13px] font-bold mt-0.5 inline-flex items-center gap-1 ${live ? 'text-primary' : 'text-amber-700'}`}>
                      <CalendarClock className="w-3.5 h-3.5" />{b.start_at ? `من ${fmtDate(b.start_at)}` : ''}{b.end_at ? ` لـ ${fmtDate(b.end_at)}` : ' · على طول'}{!live && b.is_active ? ' · مش ظاهر دلوقتي' : ''}
                    </p>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-2 shrink-0">
                  <button onClick={() => toggleActive(b)} className={`min-h-[40px] px-3 rounded-full text-[15px] font-bold ${b.is_active ? 'bg-primary text-white' : 'bg-stone-200 text-stone-600'}`}>{b.is_active ? 'مفعّل' : 'متوقف'}</button>
                  <div className="flex gap-2">
                    <button onClick={() => setEdit(b)} className="w-11 h-11 rounded-xl bg-white flex items-center justify-center" aria-label="تعديل"><Pencil className="w-4 h-4 text-primary" /></button>
                    <button onClick={() => setDel(b)} className="w-11 h-11 rounded-xl bg-white flex items-center justify-center" aria-label="حذف"><Trash2 className="w-4 h-4 text-red-600" /></button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'تعديل البانر' : 'بانر جديد'}>
        {edit && <BannerForm key={edit.id || 'new'} initial={edit} legacyMode={legacyMode} cats={cats || []} stores={stores || []} products={products || []} onSave={save} busy={busy} count={sorted.length} />}
      </Sheet>
      <Confirm open={!!del} title="حذف البانر؟" text="البانر هيتمسح نهائيًا. لو عايز توقفه بس، استخدم زرار التفعيل." confirmText="حذف" danger busy={busy} onClose={() => setDel(null)} onConfirm={remove} />
    </div>
  )
}

function Choice({ options, value, onChange, cols = 2 }) {
  return (
    <div className={`grid gap-2 ${cols === 4 ? 'grid-cols-2 sm:grid-cols-4' : cols === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)}
          className={`min-h-[46px] rounded-2xl font-bold text-[14px] px-2 ${value === o.id ? 'bg-primary text-white' : 'bg-white border border-black/10 text-stone-700'}`}>{o.label}</button>
      ))}
    </div>
  )
}

function BannerForm({ initial, legacyMode, cats, stores, products, onSave, busy, count }) {
  const t0 = bannerTarget(initial)
  const [v, setV] = useState(() => ({
    image: initial.image || '',
    title: initial.title || '',
    is_active: initial.is_active ?? true,
    placement: initial.placement || 'home',
    placement_ref: initial.placement_ref || '',
    display: bannerDisplay(initial, legacyMode),
    frequency: initial.frequency || 'every_open',
    start_at: initial.start_at || '',
    end_at: initial.end_at || '',
    has_button: !!(initial.button_text && t0),
    button_text: initial.button_text || '',
    button_type: t0?.type || 'category',
    button_target: t0?.target || '',
    sort: initial.sort ?? count + 1,
  }))
  const [errs, setErrs] = useState({})
  const set = (k, x) => { setV((p) => ({ ...p, [k]: x })); setErrs((e) => ({ ...e, [k]: '' })) }

  const offers = products.filter((p) => Number(p.old_price) > Number(p.price))
  const storeName = (id) => stores.find((s) => s.id === id)?.name || ''
  const targetOptions = v.button_type === 'category' ? cats.map((c) => ({ value: c.id, label: c.name }))
    : v.button_type === 'store' ? stores.map((s) => ({ value: s.id, label: s.name }))
      : v.button_type === 'product' ? products.map((p) => ({ value: p.id, label: `${p.name} — ${storeName(p.store_id)}` }))
        : v.button_type === 'offer' ? offers.map((p) => ({ value: p.id, label: `${p.name} — ${storeName(p.store_id)}` }))
          : null

  const submit = (e) => {
    e.preventDefault()
    const er = {}
    if (!v.image) er.image = 'ارفع صورة البانر'
    if (v.start_at && v.end_at && new Date(v.end_at) <= new Date(v.start_at)) er.end_at = 'وقت النهاية لازم يكون بعد البداية'
    if (v.has_button) {
      if (!v.button_text.trim()) er.button_text = 'اكتب نص الزرار'
      if (!String(v.button_target || '').trim()) er.button_target = 'اختار الزرار بيودي لفين'
    }
    setErrs(er)
    if (Object.keys(er).length) return
    const prod = products.find((p) => p.id === v.button_target)
    onSave({
      image: v.image, title: v.title.trim(), is_active: !!v.is_active,
      placement: v.placement,
      placement_ref: v.placement === 'category' || v.placement === 'store' ? v.placement_ref : '',
      display: v.display, frequency: v.frequency,
      start_at: v.start_at, end_at: v.end_at,
      button_text: v.has_button ? v.button_text.trim() : '',
      button_type: v.has_button ? v.button_type : '',
      button_target: v.has_button ? String(v.button_target).trim() : '',
      button_store_id: v.has_button && (v.button_type === 'product' || v.button_type === 'offer') ? (prod?.store_id || '') : '',
      sort: v.sort === '' || v.sort == null ? count + 1 : Number(v.sort),
    })
  }
  const Err = ({ k }) => (errs[k] ? <p className="text-red-600 text-[15px] font-semibold mt-1">{errs[k]}</p> : null)

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <ImageUpload label="صورة البانر (العرض ضعف الطول 2:1)" value={v.image} onChange={(x) => set('image', x)} />
        <Err k="image" />
      </div>
      <Field label="عنوان (اختياري، للإدارة بس)"><input className="field" value={v.title} onChange={(e) => set('title', e.target.value)} /></Field>
      <div className="card px-4"><Toggle label="مفعّل" checked={v.is_active} onChange={(x) => set('is_active', x)} /></div>

      <div>
        <span className="block font-bold text-[16px] mb-1.5">يظهر فين؟</span>
        <Choice options={BANNER_PLACES} value={v.placement} onChange={(x) => { set('placement', x); set('placement_ref', '') }} cols={4} />
        {(v.placement === 'category' || v.placement === 'store') && (
          <select className="field mt-2" value={v.placement_ref} onChange={(e) => set('placement_ref', e.target.value)}>
            <option value="">{v.placement === 'category' ? 'كل الأقسام' : 'كل المتاجر'}</option>
            {(v.placement === 'category' ? cats.map((c) => ({ id: c.id, name: c.name })) : stores).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        )}
      </div>

      <div>
        <span className="block font-bold text-[16px] mb-1.5">طريقة العرض</span>
        <Choice options={BANNER_DISPLAYS} value={v.display} onChange={(x) => set('display', x)} cols={4} />
        <p className="text-stone-500 text-[14px] mt-1">المنبثق بيظهر بعد الثواني اللي محددها في الإعدادات.</p>
      </div>

      <div>
        <span className="block font-bold text-[16px] mb-1.5">عدد مرات الظهور للعميل</span>
        <Choice options={BANNER_FREQS} value={v.frequency} onChange={(x) => set('frequency', x)} />
        <p className="text-stone-500 text-[14px] mt-1">لو العميل قفله بعلامة X، مش هيظهر تاني لحد ما يعدّي الوقت ده.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="يبدأ من (اختياري)" hint="فاضي = من دلوقتي">
          <input type="datetime-local" className="field" dir="ltr" value={v.start_at} onChange={(e) => set('start_at', e.target.value)} />
        </Field>
        <div>
          <Field label="ينتهي في (اختياري)" hint="فاضي = شغال على طول">
            <input type="datetime-local" className="field" dir="ltr" value={v.end_at} onChange={(e) => set('end_at', e.target.value)} />
          </Field>
          <Err k="end_at" />
        </div>
      </div>

      <div className="card px-4"><Toggle label="فيه زرار على البانر" checked={v.has_button} onChange={(x) => set('has_button', x)} /></div>
      {v.has_button ? (
        <div className="space-y-3">
          <div>
            <Field label="نص الزرار"><input className={`field ${errs.button_text ? '!border-red-500' : ''}`} value={v.button_text} onChange={(e) => set('button_text', e.target.value)} placeholder="مثال: اطلب دلوقتي" /></Field>
            <Err k="button_text" />
          </div>
          <div>
            <span className="block font-bold text-[16px] mb-1.5">الزرار بيودي لـ</span>
            <Choice options={BANNER_TARGETS} value={v.button_type} onChange={(x) => { set('button_type', x); set('button_target', '') }} cols={3} />
          </div>
          <div>
            {targetOptions ? (
              <select className={`field ${errs.button_target ? '!border-red-500' : ''}`} value={v.button_target} onChange={(e) => set('button_target', e.target.value)}>
                <option value="">اختار…</option>
                {targetOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input className={`field ${errs.button_target ? '!border-red-500' : ''}`} dir="ltr" value={v.button_target} onChange={(e) => set('button_target', e.target.value)} placeholder="https://… أو tel:01xxxxxxxxx" />
            )}
            {v.button_type === 'offer' && !offers.length && <p className="text-stone-500 text-[14px] mt-1">مفيش عروض دلوقتي — العرض هو منتج ليه سعر قديم أعلى من سعره.</p>}
            <Err k="button_target" />
          </div>
        </div>
      ) : <p className="text-stone-500 text-[14px] -mt-2">من غير زرار: الضغط على البانر مبيعملش حاجة.</p>}

      <Field label="الترتيب (رقم)" hint="1 = أول بانر">
        <input className="field" type="number" inputMode="numeric" value={v.sort ?? ''} onChange={(e) => set('sort', e.target.value)} />
      </Field>
      <Btn type="submit" busy={busy} className="w-full">حفظ</Btn>
    </form>
  )
}
