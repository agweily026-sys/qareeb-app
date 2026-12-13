import React, { useEffect, useState } from 'react'
import { ReceiptText, Phone, FileText, EyeOff, Ban, RotateCcw, Trash2, Layers, Check, Search } from 'lucide-react'
import { db } from '../../lib/db'
import { useLiveShared } from '../../lib/useLive'
import OrderDetailsSheet from '../../components/OrderDetails'
import { Btn, Confirm, Empty, PageLoader, Sheet, toast, SearchBox } from '../../components/ui'
import { egp, fmtDate, useMe, errText, groupOrders, orderStatusLabel, ADMIN_CANCEL_REASONS, unitMatches, unitStatusLabel } from '../../shared'
import { sendNotes, NOTE } from '../../notify'

const FILTERS = [
  { id: 'all', label: 'الكل' },
  { id: 'new', label: 'جديد', match: ['new'] },
  { id: 'confirmed', label: 'جاري التجهيز', match: ['confirmed'] },
  { id: 'way', label: 'في الطريق', match: ['picked_up', 'on_the_way', 'arrived'] },
  { id: 'delivered', label: 'مستني تأكيد العميل', match: ['delivered'] },
  { id: 'completed', label: 'تم الاستلام', match: ['completed'] },
  { id: 'canceled', label: 'ملغي', match: ['canceled'] },
  { id: 'rejected', label: 'مرفوض', match: ['rejected'] },
]
const ENDED = ['rejected', 'canceled', 'completed']

async function runBatchOrFallback(ops = []) {
  if (typeof db.batch === 'function') {
    return db.batch(ops)
  }
  const results = []
  for (const op of ops) {
    if (op.action === 'insertShared') {
      results.push(
        await db.insertShared(op.collection, op.data, undefined, {
          groupId: op.groupId,
          visibility: op.visibleTo ? 'public' : 'public',
        })
      )
    } else if (op.action === 'updateShared') {
      results.push(await db.updateShared(op.collection, op.id, op.data))
    } else if (op.action === 'deleteShared') {
      results.push(await db.deleteShared(op.collection, op.id))
    }
  }
  return results
}

export default function AdminOrders() {
  const me = useMe()
  const { data, loading } = useLiveShared('orders', { order: '-createdAt', limit: 300 })
  const [localOrders, setLocalOrders] = useState([])
  const [f, setF] = useState('all')
  const [q, setQ] = useState('')
  const [stats, setStats] = useState(null)
  const [openId, setOpenId] = useState('')
  const [busyId, setBusyId] = useState('')
  const [rejecting, setRejecting] = useState(null)
  const [canceling, setCanceling] = useState(null)
  const [restoring, setRestoring] = useState(null)
  const [deleting, setDeleting] = useState(null)

  useEffect(() => {
    setLocalOrders(Array.isArray(data) ? data : [])
  }, [data])

  useEffect(() => {
    Promise.all([
      db.countShared('orders').catch(() => localOrders.length),
      db.countShared('orders', { status: { in: ['delivered', 'completed'] } }).catch(
        () => localOrders.filter((o) => ['delivered', 'completed'].includes(o.status)).length
      ),
    ])
      .then(([total, delivered]) => setStats({ total, delivered }))
      .catch(() => {})
  }, [localOrders.length])

  const patchOrderInState = (orderId, patch) => {
    setLocalOrders((prev) =>
      prev.map((item) => (String(item.id) === String(orderId) ? { ...item, ...patch } : item))
    )
  }

  const removeOrdersFromState = (ids = []) => {
    const idSet = new Set(ids.map(String))
    setLocalOrders((prev) => prev.filter((item) => !idSet.has(String(item.id))))
  }

  const units = groupOrders(localOrders)
  const match = FILTERS.find((x) => x.id === f)?.match
  const found = q.trim() ? units.filter((u) => unitMatches(u, q)) : units
  const rows = match ? found.filter((u) => u.parts.some((p) => match.includes(p.status))) : found
  const opened = localOrders.find((o) => o.id === openId) || null

  const moveOrderTo = async (o, nextStatus, { toastText, customerText, customerStatus, extra = {} } = {}) => {
    setBusyId(o.id)
    try {
      const actorId = me?.user?.id || 'admin'
      const now = new Date().toISOString()
      const patch = {
        status: nextStatus,
        updated_at: now,
        [`${nextStatus}_at`]: now,
        ...extra,
      }
      await db.updateShared('orders', o.id, patch)
      patchOrderInState(o.id, patch)
      if (toastText) toast(toastText)
      if (customerText && o.customer_id) {
        try {
          sendNotes(o, actorId, [
            {
              role: 'customer',
              userId: o.customer_id,
              title: customerText,
              status: customerStatus || orderStatusLabel({ ...o, status: nextStatus }),
              kind: nextStatus,
            },
          ])
        } catch {}
      }
    } catch (e) {
      toast(errText(e, 'تعذر تحديث حالة الطلب'))
    } finally {
      setBusyId('')
    }
  }

  const reject = async () => {
    const o = rejecting
    if (!o) return
    setBusyId(o.id)
    try {
      await db.updateShared('orders', o.id, { status: 'rejected', rejected_at: new Date().toISOString() })
      patchOrderInState(o.id, { status: 'rejected' })
      setRejecting(null)
      toast('تم رفض الطلب')
    } catch (e) {
      toast(errText(e, 'تعذر رفض الطلب'))
    } finally {
      setBusyId('')
    }
  }

  const jobsOf = async (parts) => {
    const ids = parts.map((p) => p.id)
    return db.selectShared('jobs', { id: { in: ids } }).catch(() => [])
  }

  const doCancel = async (reason) => {
    const u = canceling
    if (!u) return
    setBusyId(u.id)
    try {
      const live = u.parts.filter((p) => !ENDED.includes(p.status))
      if (!live.length) throw { say: 'الطلب ده اتقفل خلاص' }
      const jobs = await jobsOf(live)
      const now = new Date().toISOString()
      const cancelPatch = {
        status: 'canceled',
        canceled_by_role: 'admin',
        cancel_reason: reason,
        canceled_at: now,
      }
      await runBatchOrFallback([
        ...live.map((p) => ({
          action: 'updateShared',
          collection: 'orders',
          id: p.id,
          data: { ...cancelPatch, prev_status: p.status },
        })),
        ...jobs
          .filter((j) => j.status !== 'delivered' && j.status !== 'canceled')
          .map((j) => ({ action: 'updateShared', collection: 'jobs', id: j.id, data: { status: 'canceled' } })),
      ])
      live.forEach((p) => patchOrderInState(p.id, cancelPatch))
      const no = u.order_no
      const custTitle = `تم إلغاء طلبك رقم ${no} - السبب: ${reason}`
      const staffTitle = `الإدارة لغت الطلب رقم ${no} - السبب: ${reason}`
      const caps = new Set()
      live.forEach((p, i) => {
        try {
          const o = { ...p, order_no: no }
          const notes = [
            ...(i === 0
              ? [{ role: 'customer', userId: p.customer_id, title: custTitle, status: 'ملغي من الإدارة', kind: 'canceled' }]
              : []),
            ...(!p.merchant_hidden && p.merchant_id
              ? [{ role: 'merchant', userId: p.merchant_id, title: staffTitle, status: 'ملغي من الإدارة', kind: 'canceled' }]
              : []),
          ]
          if (p.captain_id && !caps.has(p.captain_id)) {
            caps.add(p.captain_id)
            notes.push({ role: 'captain', userId: p.captain_id, title: staffTitle, status: 'ملغي من الإدارة', kind: 'canceled' })
          }
          sendNotes(o, me?.user?.id || '', notes)
        } catch {}
      })
      setCanceling(null)
      toast('اتلغى الطلب، والعميل اتبلغ بالسبب ✓')
    } catch (e) {
      toast(errText(e))
    } finally {
      setBusyId('')
    }
  }

  const doRestore = async () => {
    const u = restoring
    if (!u) return
    setBusyId(u.id)
    try {
      const parts = u.parts.filter((p) => p.status === 'canceled')
      const jobs = await jobsOf(parts)
      const jobIds = new Set(jobs.map((j) => j.id))
      const now = new Date().toISOString()
      const ops = []
      const statePatches = []
      for (const p of parts) {
        const nextStatus = jobIds.has(p.id) ? 'confirmed' : 'new'
        const patch = {
          status: nextStatus,
          restored_at: now,
          cancel_reason: '',
          canceled_by_role: '',
          captain_id: null,
          captain_name: '',
          captain_phone: '',
        }
        ops.push({ action: 'updateShared', collection: 'orders', id: p.id, data: patch })
        statePatches.push({ id: p.id, patch })
      }
      for (const j of jobs) {
        ops.push({ action: 'updateShared', collection: 'jobs', id: j.id, data: { status: 'ready', captain_id: null, captain_phone: '' } })
      }
      await runBatchOrFallback(ops)
      statePatches.forEach(({ id, patch }) => patchOrderInState(id, patch))
      if (parts[0]) {
        try {
          sendNotes({ ...parts[0], order_no: u.order_no }, me?.user?.id || '', [
            { role: 'customer', userId: parts[0].customer_id, title: `طلبك رقم ${u.order_no} رجع تاني`, status: 'جاري التنفيذ', kind: 'restored' },
          ])
        } catch {}
      }
      setRestoring(null)
      toast('الطلب رجع ✓')
    } catch (e) {
      toast(errText(e))
    } finally {
      setBusyId('')
    }
  }

  const doDelete = async () => {
    const u = deleting
    if (!u) return
    setBusyId(u.id)
    try {
      const jobs = await jobsOf(u.parts)
      await runBatchOrFallback([
        ...u.parts.map((p) => ({ action: 'deleteShared', collection: 'orders', id: p.id })),
        ...jobs.map((j) => ({ action: 'deleteShared', collection: 'jobs', id: j.id })),
      ])
      removeOrdersFromState(u.parts.map((p) => p.id))
      setDeleting(null)
      toast('اتحذف الطلب نهائيًا')
    } catch (e) {
      toast(errText(e))
    } finally {
      setBusyId('')
    }
  }

  const renderStageControls = (o) => {
    const disabled = busyId === o.id
    if (o.status === 'new') {
      return (
        <div className="flex flex-wrap gap-2 mt-1.5">
          <Btn
            className="flex-1 !min-h-[42px] text-[14px]"
            busy={disabled}
            onClick={() =>
              moveOrderTo(o, 'confirmed', {
                toastText: 'تم استلام الطلب وبدء التجهيز ✓',
                customerText: NOTE?.preparingCustomer || `طلبك رقم ${o.order_no} جاري تجهيزه`,
                customerStatus: 'جاري التجهيز',
                extra: { confirmed_by: me?.user?.id || 'admin' },
              })
            }
          >
            استلام وتجهيز
          </Btn>
          <Btn variant="danger" className="!min-h-[42px] text-[14px]" disabled={disabled} onClick={() => setRejecting(o)}>
            رفض
          </Btn>
        </div>
      )
    }

    if (o.status === 'confirmed') {
      return (
        <div className="flex flex-wrap gap-2 mt-1.5">
          <Btn
            className="flex-1 !min-h-[42px] text-[14px]"
            busy={disabled}
            onClick={() =>
              moveOrderTo(o, 'picked_up', {
                toastText: 'تم استلام الطلب للخروج للتوصيل ✓',
                customerText: `تم استلام طلبك رقم ${o.order_no} وهو في طريقه إليك`,
                customerStatus: 'في الطريق',
              })
            }
          >
            استلام / خروج للتوصيل
          </Btn>
          <Btn
            variant="soft"
            className="!min-h-[42px] text-[14px]"
            busy={disabled}
            onClick={() =>
              moveOrderTo(o, 'delivered', {
                toastText: 'تم تسجيل التوصيل ✓',
                customerText: `تم توصيل طلبك رقم ${o.order_no}`,
                customerStatus: 'تم التوصيل',
              })
            }
          >
            تم التوصيل
          </Btn>
        </div>
      )
    }

    if (['picked_up', 'on_the_way'].includes(o.status)) {
      return (
        <div className="flex flex-wrap gap-2 mt-1.5">
          <Btn
            variant="soft"
            className="!min-h-[42px] text-[14px]"
            busy={disabled}
            onClick={() =>
              moveOrderTo(o, 'arrived', {
                toastText: 'تم تسجيل الوصول للعميل ✓',
                customerText: `وصل طلبك رقم ${o.order_no} إلى موقعك`,
                customerStatus: 'وصل للعميل',
              })
            }
          >
            وصل للعميل
          </Btn>
          <Btn
            className="flex-1 !min-h-[42px] text-[14px]"
            busy={disabled}
            onClick={() =>
              moveOrderTo(o, 'delivered', {
                toastText: 'تم توصيل الطلب ✓',
                customerText: `تم توصيل طلبك رقم ${o.order_no}`,
                customerStatus: 'تم التوصيل',
              })
            }
          >
            تم التوصيل
          </Btn>
        </div>
      )
    }

    if (o.status === 'arrived') {
      return (
        <div className="flex flex-wrap gap-2 mt-1.5">
          <Btn
            className="flex-1 !min-h-[42px] text-[14px]"
            busy={disabled}
            onClick={() =>
              moveOrderTo(o, 'delivered', {
                toastText: 'تم توصيل الطلب ✓',
                customerText: `تم توصيل طلبك رقم ${o.order_no}`,
                customerStatus: 'تم التوصيل',
              })
            }
          >
            تم التوصيل
          </Btn>
          <Btn
            variant="soft"
            className="!min-h-[42px] text-[14px]"
            busy={disabled}
            onClick={() =>
              moveOrderTo(o, 'completed', {
                toastText: 'تم إتمام الطلب ✓',
                customerText: `تم إتمام طلبك رقم ${o.order_no} بنجاح`,
                customerStatus: 'تم الاستلام',
              })
            }
          >
            إتمام الطلب
          </Btn>
        </div>
      )
    }

    if (o.status === 'delivered') {
      return (
        <div className="flex flex-wrap gap-2 mt-1.5">
          <Btn
            className="flex-1 !min-h-[42px] text-[14px]"
            busy={disabled}
            onClick={() =>
              moveOrderTo(o, 'completed', {
                toastText: 'تم إتمام الطلب بنجاح ✓',
                customerText: `تم إتمام طلبك رقم ${o.order_no} بنجاح`,
                customerStatus: 'تم الاستلام',
              })
            }
          >
            تأكيد وإتمام الطلب
          </Btn>
        </div>
      )
    }

    return null
  }

  return (
    <div>
      <h1 className="font-display font-extrabold text-[26px] text-primary mb-3">كل الطلبات</h1>
      <SearchBox value={q} onChange={setQ} placeholder="ابحث برقم الطلب أو اسم المتجر أو الكابتن أو العميل" className="mb-3" />
      {stats && (
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="card p-4">
            <p className="text-stone-500">إجمالي الطلبات</p>
            <p className="font-display font-extrabold text-3xl text-primary">{stats.total}</p>
          </div>
          <div className="card p-4">
            <p className="text-stone-500">تم توصيلها</p>
            <p className="font-display font-extrabold text-3xl text-primary">{stats.delivered}</p>
          </div>
        </div>
      )}
      <div className="flex gap-2 mb-4 overflow-x-auto">
        {FILTERS.map((x) => (
          <button
            key={x.id}
            onClick={() => setF(x.id)}
            className={`shrink-0 min-h-[44px] px-4 rounded-full font-bold ${
              f === x.id ? 'bg-primary text-white' : 'bg-secondary text-primary'
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>
      {loading && localOrders.length === 0 ? (
        <PageLoader />
      ) : rows.length === 0 ? (
        q.trim() ? (
          <Empty icon={Search} title="مفيش نتائج" text="جرّب رقم الطلب أو اسم المتجر أو الكابتن أو رقم العميل" />
        ) : (
          <Empty icon={ReceiptText} title="مفيش طلبات" />
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {rows.map((u) => {
            const first = u.first
            const canceledPart = u.parts.find((p) => p.status === 'canceled')
            const hasLive = u.parts.some((p) => !ENDED.includes(p.status))
            const cap = u.parts.find((p) => p.captain_name)
            return (
              <div key={u.id} className={`card p-4 ${u.parts.some((p) => p.status === 'new') ? 'ring-2 ring-primary' : ''}`}>
                <div className="flex justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[18px]">
                      #{u.order_no} · {u.bundle ? `${u.parts.length} متاجر` : first.store_name}
                    </p>
                    <p className="text-stone-500 text-[16px]">
                      {fmtDate(u.createdAt)}
                      {first.district_name ? ` · ${first.district_name}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 h-fit text-[13px] font-bold rounded-full px-3 py-1 ${
                      ['rejected', 'canceled'].includes(u.status) ? 'bg-red-50 text-red-700' : 'bg-white text-primary'
                    }`}
                  >
                    {unitStatusLabel(u)}
                  </span>
                </div>
                {u.bundle && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-bold rounded-full px-3 py-1 bg-amber-50 text-amber-900">
                    <Layers className="w-4 h-4" />
                    طلب مجمع — كابتن التطبيق بيجمعه
                  </p>
                )}
                {u.status === 'canceled' && canceledPart && (
                  <div className="mt-2 rounded-xl bg-red-50 text-red-800 px-3 py-2 text-[15px] font-semibold space-y-0.5">
                    {canceledPart.cancel_reason && <p className="break-words">السبب: {canceledPart.cancel_reason}</p>}
                    <p>
                      لغاه:{' '}
                      {canceledPart.canceled_by_name ||
                        (canceledPart.canceled_by_role === 'customer' ? first.customer_name : 'الإدارة')}
                      {canceledPart.canceled_at ? ` · ${fmtDate(canceledPart.canceled_at)}` : ''}
                    </p>
                  </div>
                )}
                {u.parts.some((p) => p.merchant_hidden) && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-bold rounded-full px-3 py-1 bg-amber-50 text-amber-800">
                    <EyeOff className="w-4 h-4" />
                    مخفي عن صاحب المتجر — الإدارة بتتابعه
                  </p>
                )}
                <div className="mt-2 text-[16px] space-y-1">
                  <p>
                    العميل: <b>{first.customer_name}</b>{' '}
                    {(first.customer_phone || first.phone) && (
                      <a href={`tel:${first.customer_phone || first.phone}`} className="text-primary" dir="ltr">
                        <Phone className="w-3.5 h-3.5 inline" /> {first.customer_phone || first.phone}
                      </a>
                    )}
                  </p>
                  <p>
                    الكابتن: <b>{cap?.captain_name || '—'}</b>{' '}
                    {cap?.captain_phone && (
                      <a href={`tel:${cap.captain_phone}`} className="text-primary" dir="ltr">
                        {cap.captain_phone}
                      </a>
                    )}
                  </p>
                  <p className="text-stone-600 break-words">{first.address}</p>
                </div>

                <div className="mt-2 space-y-2">
                  {u.parts.map((o) => (
                    <div key={o.id} className="rounded-2xl bg-white p-3">
                      <div className="flex justify-between gap-2">
                        <p className="font-bold min-w-0 break-words">{o.store_name}</p>
                        <span
                          className={`shrink-0 text-[12px] font-bold rounded-full px-2.5 py-0.5 ${
                            ['rejected', 'canceled'].includes(o.status) ? 'bg-red-50 text-red-700' : 'bg-secondary text-primary'
                          }`}
                        >
                          {orderStatusLabel(o)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[15px] text-stone-600 mt-1">
                        <span>
                          {(o.items || []).reduce((s, i) => s + i.qty, 0)} منتج · توصيل{' '}
                          {Number(o.delivery_fee) === 0 ? 'مجانًا' : egp(o.delivery_fee)}
                        </span>
                        <b className="text-primary">{egp(o.total)}</b>
                      </div>
                      <Btn variant="ghost" className="w-full !min-h-[42px] mt-1 text-[15px]" onClick={() => setOpenId(o.id)}>
                        <FileText className="w-4 h-4" />
                        التفاصيل · نسخ / طباعة
                      </Btn>
                      {renderStageControls(o)}
                    </div>
                  ))}
                </div>

                <div className="flex justify-between mt-3 pt-2 border-t border-black/5 font-bold">
                  <span>الإجمالي</span>
                  <span className="text-primary">{egp(u.total)}</span>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {hasLive && (
                    <Btn variant="danger" className="flex-1 !min-h-[46px]" onClick={() => setCanceling(u)}>
                      <Ban className="w-4 h-4" />
                      إلغاء الطلب
                    </Btn>
                  )}
                  {u.status === 'canceled' && (
                    <Btn variant="soft" className="flex-1 !min-h-[46px]" onClick={() => setRestoring(u)}>
                      <RotateCcw className="w-4 h-4" />
                      رجّع الطلب
                    </Btn>
                  )}
                  <Btn variant="ghost" className="!min-h-[46px] text-red-700" onClick={() => setDeleting(u)}>
                    <Trash2 className="w-4 h-4" />
                    حذف نهائي
                  </Btn>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <OrderDetailsSheet order={opened} onClose={() => setOpenId('')} />
      <Confirm
        open={!!rejecting}
        title="رفض الطلب؟"
        text="العميل هيتبلغ إن الطلب اترفض."
        confirmText="رفض الطلب"
        danger
        busy={!!busyId}
        onClose={() => setRejecting(null)}
        onConfirm={reject}
      />
      <AdminCancelSheet open={!!canceling} busy={!!busyId} onClose={() => setCanceling(null)} onConfirm={doCancel} />
      <Confirm
        open={!!restoring}
        title="ترجّع الطلب؟"
        text="الطلب هيرجع زي ما كان قبل الإلغاء، ولو المتجر كان استلمه هيرجع متاح للكباتن من جديد. العميل هيتبلغ."
        confirmText="رجّع الطلب"
        busy={!!busyId}
        onClose={() => setRestoring(null)}
        onConfirm={doRestore}
      />
      <Confirm
        open={!!deleting}
        title="حذف الطلب نهائيًا؟"
        text="الطلب هيتمسح من القايمة عند الكل ومش هيرجع تاني."
        confirmText="حذف نهائي"
        danger
        busy={!!busyId}
        onClose={() => setDeleting(null)}
        onConfirm={doDelete}
      />
    </div>
  )
}

function AdminCancelSheet({ open, onClose, onConfirm, busy }) {
  const [pick, setPick] = useState('')
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    if (open) {
      setPick('')
      setText('')
      setErr('')
    }
  }, [open])
  const submit = () => {
    const reason = [pick, text.trim()].filter(Boolean).join(' — ')
    if (!reason) return setErr('لازم تكتب سبب الإلغاء')
    onConfirm(reason)
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="سبب الإلغاء"
      footer={
        <div className="flex gap-3">
          <Btn variant="danger" className="flex-1" busy={busy} onClick={submit}>
            إلغاء الطلب
          </Btn>
          <Btn variant="soft" className="flex-1" onClick={onClose}>
            رجوع
          </Btn>
        </div>
      }
    >
      <div className="space-y-2">
        <p className="text-stone-500 text-[15px]">السبب هيوصل للعميل في إشعار فوري.</p>
        {ADMIN_CANCEL_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => {
              setPick(pick === r ? '' : r)
              setErr('')
            }}
            className={`w-full min-h-[50px] rounded-2xl px-4 text-right font-bold flex items-center justify-between ${
              pick === r ? 'bg-primary text-white' : 'bg-secondary text-stone-800'
            }`}
          >
            {r}
            {pick === r && <Check className="w-5 h-5" />}
          </button>
        ))}
        <textarea
          className={`field min-h-[80px] mt-2 ${err ? '!border-red-500 ring-2 ring-red-200' : ''}`}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setErr('')
          }}
          placeholder="أو اكتب السبب بنفسك"
        />
        {err && <p className="text-red-600 font-semibold">{err}</p>}
      </div>
    </Sheet>
  )
}