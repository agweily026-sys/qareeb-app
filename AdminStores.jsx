import React, { useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Store as StoreIcon, Phone, Package, EyeOff, Eye, RefreshCw, CalendarClock } from 'lucide-react'
import { db } from '../../lib/db'
import { team } from '../../lib/team'
import { useLiveShared } from '../../lib/useLive'
import StoreForm from '../../components/StoreForm'
import ProductsManager from '../../components/ProductsManager'
import { Btn, Img, Sheet, Empty, PageLoader, Confirm, toast } from '../../components/ui'
import { getGids, errText, isStoreActive, subEndDate, subDaysLeft, dateOnly, addMonths } from '../../shared'

export default function AdminStores() {
  const { data: stores, loading } = useLiveShared('stores', { order: '-createdAt' })
  const { data: cats } = useLiveShared('categories')
  const { data: products } = useLiveShared('products')
  const { data: renewals } = useLiveShared('renewals', { filters: { status: 'pending' }, order: '-createdAt' })
  const [merchants, setMerchants] = useState([])
  const [edit, setEdit] = useState(null)
  const [prodStore, setProdStore] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [demoOpen, setDemoOpen] = useState(false)
  const [demoBusy, setDemoBusy] = useState(false)
  const demoStores = stores.filter((s) => s.is_demo)
  const pendingRenewals = renewals || []

  const deleteDemo = async () => {
    setDemoBusy(true)
    try {
      const ids = demoStores.map((s) => s.id)
      const prods = ids.length ? await db.selectAllShared('products', { store_id: { in: ids } }) : []
      const ops = [
        ...prods.map((p) => ({ action: 'deleteShared', collection: 'products', id: p.id })),
        ...ids.map((id) => ({ action: 'deleteShared', collection: 'stores', id })),
      ]
      for (let i = 0; i < ops.length; i += 20) await db.batch(ops.slice(i, i + 20))
      setDemoOpen(false); toast('اتمسحت المتاجر التجريبية ✓')
    } catch (e) { toast(errText(e)) } finally { setDemoBusy(false) }
  }

  useEffect(() => {
    team.listMembers({ list: 'users' }).then((l) => setMerchants(l.filter((m) => m.role === 'merchant'))).catch(() => {})
  }, [])
  const mById = useMemo(() => Object.fromEntries(merchants.map((m) => [m.userId, m])), [merchants])
  const catById = useMemo(() => Object.fromEntries(cats.map((c) => [c.id, c])), [cats])
  const countByStore = useMemo(() => {
    const m = {}
    for (const p of products) m[p.store_id] = (m[p.store_id] || 0) + 1
    return m
  }, [products])
  // keep the opened sheet's store in sync with live edits (name, owner, suspension)
  const liveProdStore = prodStore ? stores.find((s) => s.id === prodStore.id) || prodStore : null

  const save = async (d) => {
    setSaving(true)
    try {
      if (edit?.id) await db.updateShared('stores', edit.id, d)
      else {
        const gids = await getGids()
        const id = await db.insertShared('stores', { ...d, suspended: false }, undefined, { groupId: gids.users, visibleTo: 'public' })
        if (d.suspended) {
          const newId = id?.id || id
          if (newId) await db.updateShared('stores', newId, { suspended: true })
        }
      }
      setEdit(null); toast('تم الحفظ ✓')
    } catch (e) { toast(errText(e)) } finally { setSaving(false) }
  }
  const toggleOrdersBlock = async (s) => {
    setBusyId('ob' + s.id)
    try {
      await db.updateShared('stores', s.id, { orders_blocked: !s.orders_blocked })
      toast(s.orders_blocked ? 'الطلبات رجعت تظهر لصاحب المتجر' : 'الطلبات بقت مخفية عن صاحب المتجر')
    } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }
  const renewDirect = async (s) => {
    setBusyId('rn' + s.id)
    try {
      const cur = subEndDate(s)
      const from = cur && cur.getTime() > Date.now() ? cur : new Date()
      await db.updateShared('stores', s.id, { sub_end: addMonths(from, 1) })
      toast('تم تجديد الاشتراك شهر ✓')
    } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }
  const renewFromRequest = async (r) => {
    const s = stores.find((x) => x.id === r.store_id)
    if (!s) return toast('المتجر مش موجود')
    setBusyId('rn' + r.id)
    try {
      const cur = subEndDate(s)
      const from = cur && cur.getTime() > Date.now() ? cur : new Date()
      await db.updateShared('stores', s.id, { sub_end: addMonths(from, 1) })
      await db.updateShared('renewals', r.id, { status: 'done' }).catch(() => {})
      toast(`تم تجديد اشتراك ${s.name} شهر ✓`)
    } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }
  const toggleSuspend = async (s) => {
    setBusyId(s.id)
    try { await db.updateShared('stores', s.id, { suspended: !s.suspended }) } catch (e) { toast(errText(e)) } finally { setBusyId('') }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="font-display font-extrabold text-[26px] text-primary">المتاجر ({stores.length})</h1>
        <Btn onClick={() => setEdit({})}><Plus className="w-5 h-5" />إضافة متجر</Btn>
      </div>

      {pendingRenewals.length > 0 && (
        <div className="rounded-2xl bg-white p-4 mb-4">
          <p className="font-bold text-[18px] text-primary flex items-center gap-2"><RefreshCw className="w-5 h-5" />طلبات تجديد الاشتراك ({pendingRenewals.length})</p>
          <div className="mt-3 space-y-2">
            {pendingRenewals.map((r) => {
              const s = stores.find((x) => x.id === r.store_id)
              return (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary p-3">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{r.store_name || s?.name || 'متجر'}</p>
                    <p className="text-stone-500 text-[15px]">{s ? `الاشتراك لحد ${dateOnly(subEndDate(s)) || '—'}` : 'المتجر مش موجود'}</p>
                  </div>
                  <Btn className="shrink-0 !min-h-[44px]" busy={busyId === 'rn' + r.id} onClick={() => renewFromRequest(r)}><RefreshCw className="w-4 h-4" />تجديد شهر</Btn>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {demoStores.length > 0 && (
        <div className="rounded-2xl bg-amber-50 text-amber-900 p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
          <span className="font-semibold">فيه {demoStores.length} متجر تجريبي للعرض بس (مينفعش يتطلب منهم).</span>
          <Btn variant="danger" onClick={() => setDemoOpen(true)}>حذف المتاجر التجريبية</Btn>
        </div>
      )}
      {loading ? <PageLoader /> : stores.length === 0 ? <Empty icon={StoreIcon} title="لسه مفيش متاجر" text="أصحاب المتاجر بيسجلوا من تطبيق التاجر، أو ضيف متجر بنفسك" /> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {stores.map((s) => {
            const noMap = s.lat == null || !(s.address || '').trim()
            const owner = mById[s.owner_id]
            const n = countByStore[s.id] || 0
            return (
              <div key={s.id} className={`card p-4 ${s.suspended ? 'opacity-70' : ''}`}>
                <div className="flex gap-3 items-center">
                  <Img src={s.logo} label={s.name} className="w-16 h-16 rounded-2xl shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[18px] truncate">{s.name}</p>
                    <p className="text-stone-500 text-[16px] truncate">{catById[s.category_id]?.name || '—'} · {owner ? (owner.displayName || owner.handle) : 'بدون صاحب متجر'}</p>
                    {s.phone && <a href={`tel:${s.phone}`} className="text-stone-500 text-[16px] inline-flex items-center gap-1" dir="ltr"><Phone className="w-3.5 h-3.5" />{s.phone}</a>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {s.suspended ? <Chip bad>موقوف</Chip> : noMap ? <Chip warn>مش ظاهر: ناقص الموقع/العنوان</Chip> : <Chip>ظاهر للعملاء</Chip>}
                  <Chip muted>{s.is_open ? 'مفتوح' : 'مقفول'}</Chip>
                  <Chip muted>{n} صنف</Chip>
                  {s.is_demo && <Chip warn>تجريبي</Chip>}
                  {s.orders_blocked && <Chip warn>الطلبات مخفية عن التاجر</Chip>}
                  {s.is_private && (isStoreActive(s)
                    ? <Chip>خاص · شغال{subDaysLeft(s) != null ? ` (${subDaysLeft(s)} يوم)` : ''}</Chip>
                    : <Chip bad>خاص · منتهي — مخفي</Chip>)}
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <Btn variant="soft" className="flex-1" onClick={() => setProdStore(s)}><Package className="w-4 h-4" />الأصناف ({n})</Btn>
                  <Btn variant="soft" className="flex-1" onClick={() => setEdit(s)}><Pencil className="w-4 h-4" />تعديل المتجر</Btn>
                  <Btn variant={s.suspended ? 'primary' : 'danger'} className="flex-1" busy={busyId === s.id} onClick={() => toggleSuspend(s)}>{s.suspended ? 'إعادة تشغيل' : 'إيقاف'}</Btn>
                  <Btn variant="outline" className="w-full" busy={busyId === 'ob' + s.id} onClick={() => toggleOrdersBlock(s)}>
                    {s.orders_blocked ? <><Eye className="w-4 h-4" />إظهار الطلبات لصاحب المتجر</> : <><EyeOff className="w-4 h-4" />إخفاء الطلبات عن صاحب المتجر</>}
                  </Btn>
                  {s.is_private && (
                    <Btn variant="outline" className="w-full" busy={busyId === 'rn' + s.id} onClick={() => renewDirect(s)}><CalendarClock className="w-4 h-4" />تجديد شهر مباشرة</Btn>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'تعديل المتجر' : 'إضافة متجر'}>
        {edit && <StoreForm key={edit.id || 'new'} admin initial={edit} merchants={merchants} onSave={save} saving={saving} />}
      </Sheet>
      <Sheet open={!!liveProdStore} onClose={() => setProdStore(null)} title={`أصناف ${liveProdStore?.name || ''}`}>
        {liveProdStore && <ProductsManager key={liveProdStore.id} storeId={liveProdStore.id} ownerId={liveProdStore.owner_id || ''} stores={stores} compact />}
      </Sheet>
      <Confirm open={demoOpen} title="حذف المتاجر التجريبية؟" text={`هيتمسح ${demoStores.length} متجر تجريبي وكل أصنافهم. المتاجر الحقيقية مش هتتأثر.`}
        confirmText={demoBusy ? 'جاري الحذف…' : 'حذف'} danger
        onClose={() => !demoBusy && setDemoOpen(false)} onConfirm={() => !demoBusy && deleteDemo()} />
    </div>
  )
}

function Chip({ children, bad, warn, muted }) {
  const c = bad ? 'bg-red-50 text-red-700' : warn ? 'bg-amber-50 text-amber-800' : muted ? 'bg-white text-stone-600' : 'bg-primary text-white'
  return <span className={`text-[13px] font-bold rounded-full px-3 py-1 ${c}`}>{children}</span>
}
