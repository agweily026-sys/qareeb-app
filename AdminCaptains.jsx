import React, { useEffect, useState } from 'react'
import { Bike, Plus, Pencil, Trash2, KeyRound, Phone, Store as StoreIcon, Search, Copy, RefreshCw } from 'lucide-react'
import { db } from '../../lib/db'
import { team } from '../../lib/team'
import { social } from '../../lib/social'
import { useLiveShared } from '../../lib/useLive'
import { Btn, Img, Confirm, Empty, PageLoader, Field, ImageUpload, Sheet, toast } from '../../components/ui'
import { errText, getGids, normalizePhone, phoneError, vehicleLabel, VEHICLES, fmtDate } from '../../shared'

// الإدارة: كل كباتن كل المتاجر — إضافة / تعديل / حذف / إيقاف / إنشاء دخول
export default function AdminCaptains() {
  const { data, loading } = useLiveShared('store_captains', { order: 'name' })
  const { data: stores } = useLiveShared('stores', { order: 'name' })
  const { data: allRequests } = useLiveShared('captain_requests', { filters: { status: 'pending' }, order: '-createdAt' })
  // طلبات لينك المتجر بيوافق عليها صاحب المتجر، هنا طلبات الإدارة بس
  const requests = (allRequests || []).filter((r) => !r.store_id)
  const [reqBusy, setReqBusy] = useState('')
  const captainLink = `${(import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/+$/, '')}/captain`

  // قبول طلب انضمام من لينك الكابتن ← إنشاء دخول برقمه
  const acceptRequest = async (r) => {
    setReqBusy(r.id)
    try {
      const res = await team.createMember({ handle: r.phone, role: 'captain', displayName: r.name, list: 'team' })
      await db.updateShared('captain_requests', r.id, { status: 'accepted' }).catch(() => {})
      setLogin({ handle: r.phone, tempPassword: res?.tempPassword || '' })
      toast('تم قبول الكابتن ✓')
    } catch (e) {
      const txt = `${e?.code || ''} ${e?.message || ''}`
      toast(/EXIST|TAKEN|CONFLICT/i.test(txt) ? 'الرقم ده عنده حساب قبل كده' : errText(e))
    } finally { setReqBusy('') }
  }
  const rejectRequest = async (r) => {
    setReqBusy(r.id)
    try { await db.updateShared('captain_requests', r.id, { status: 'rejected' }); toast('اترفض الطلب') }
    catch (e) { toast(errText(e)) } finally { setReqBusy('') }
  }
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({})
  const [errs, setErrs] = useState({})
  const [canManage, setCanManage] = useState(false)
  const [login, setLogin] = useState(null) // { tempPassword, handle }
  const [loginBusy, setLoginBusy] = useState('')

  useEffect(() => { team.canManage().then(setCanManage).catch(() => setCanManage(false)) }, [])

  const storeName = (id) => (stores || []).find((s) => s.id === id)?.name || '—'
  const term = q.trim()
  const rows = (data || [])
    .filter((c) => !term || (c.name || '').includes(term) || (c.phone || '').includes(term) || storeName(c.store_id).includes(term))

  const startNew = () => {
    setEditing(null)
    setForm({ store_id: '', name: '', phone: '', photo: '', vehicle: 'motorcycle', is_active: true })
    setErrs({}); setOpen(true)
  }
  const startEdit = (c) => {
    setEditing(c)
    setForm({ store_id: c.store_id || '', name: c.name || '', phone: c.phone || '', photo: c.photo || '', vehicle: c.vehicle || 'motorcycle', is_active: c.is_active !== false })
    setErrs({}); setOpen(true)
  }

  const save = async () => {
    const e = {}
    const store = (stores || []).find((s) => s.id === form.store_id)
    if (!store) e.store_id = 'اختار المتجر'
    if ((form.name || '').trim().length < 2) e.name = 'اكتب اسم الكابتن'
    const pErr = phoneError(form.phone)
    if (pErr) e.phone = pErr
    setErrs(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const gids = await getGids()
      const row = {
        name: (form.name || '').trim(),
        phone: normalizePhone(form.phone),
        photo: form.photo || '',
        vehicle: form.vehicle || 'motorcycle',
        is_active: form.is_active !== false,
        store_id: store.id,
        store_name: store.name,
        owner_id: store.owner_id || '',
      }
      if (editing?.id) {
        await db.updateShared('store_captains', editing.id, row)
      } else {
        await db.insertShared('store_captains', { ...row, suspended: false }, undefined, {
          groupId: gids.users,
          visibleTo: row.owner_id ? 'user:' + row.owner_id : 'creator-and-admin',
          writableBy: row.owner_id ? 'user:' + row.owner_id : undefined,
        })
      }
      toast('تم الحفظ ✓')
      setOpen(false)
    } catch (e2) { toast(errText(e2)) } finally { setBusy(false) }
  }

  const remove = async () => {
    setBusy(true)
    try {
      if (del.crew_gid && del.user_id) {
        await social.setRole(del.crew_gid, del.user_id, 'removed').catch(() => {})
        await db.updateShared('captain_requests', `${del.store_id}:${del.user_id}`, { status: 'removed' }).catch(() => {})
      }
      await db.deleteShared('store_captains', del.id); setDel(null); toast('اتحذف الكابتن')
    }
    catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  const toggle = async (c) => {
    const next = c.is_active === false
    setBusy(true)
    try {
      await db.updateShared('store_captains', c.id, { is_active: next })
      if (c.crew_gid && c.user_id) {
        await social.setRole(c.crew_gid, c.user_id, next ? 'captain' : 'paused').catch(() => {})
        await db.updateShared('captain_requests', `${c.store_id}:${c.user_id}`, { status: next ? 'accepted' : 'suspended' }).catch(() => {})
      } else if (c.user_id) {
        await (next ? team.enableMember(c.user_id) : team.disableMember(c.user_id)).catch(() => {})
      }
      toast(next ? 'تم تشغيل الكابتن ✓' : 'تم إيقاف الكابتن')
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  // إنشاء دخول للكابتن عشان يقدر يفتح تطبيق الكابتن برقمه
  const createLogin = async (c) => {
    setLoginBusy(c.id)
    try {
      const res = await team.createMember({ handle: c.phone, role: 'captain', displayName: c.name, list: 'team' })
      if (res?.userId) await db.updateShared('store_captains', c.id, { user_id: res.userId }).catch(() => {})
      setLogin({ handle: c.phone, tempPassword: res?.tempPassword || '' })
      toast('تم إنشاء الدخول ✓')
    } catch (e) { toast(errText(e)) } finally { setLoginBusy('') }
  }

  const copy = async (v) => { try { await navigator.clipboard.writeText(v); toast('اتنقل ✓') } catch { toast('انسخه بإيدك') } }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h1 className="font-display font-extrabold text-[26px] text-primary">كباتن المتاجر</h1>
          <p className="text-stone-500 text-[15px]">كل كباتن المتاجر في مكان واحد.</p>
        </div>
        <Btn onClick={startNew} className="shrink-0"><Plus className="w-5 h-5" />إضافة كابتن</Btn>
      </div>

      {/* لينك الكابتن: بيفتح تطبيق الكابتن بس */}
      <div className="card p-4 mb-4">
        <p className="font-bold text-[16px]">لينك تسجيل الكباتن</p>
        <p className="text-stone-500 text-[15px]">ابعته للكابتن — بيفتح تطبيق الكابتن مباشرة، ومنه يبعت طلب انضمام.</p>
        <div className="flex gap-2 mt-2">
          <span className="flex-1 min-w-0 rounded-xl bg-white px-3 py-2.5 font-mono text-[14px] truncate" dir="ltr">{captainLink}</span>
          <Btn variant="soft" className="!min-h-[44px] shrink-0" onClick={() => copy(captainLink)}><Copy className="w-4 h-4" />نسخ</Btn>
        </div>
      </div>

      {(requests || []).length > 0 && (
        <div className="mb-5">
          <p className="font-display font-extrabold text-[20px] text-primary mb-2">طلبات انضمام جديدة ({requests.length})</p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {requests.map((r) => (
              <div key={r.id} className="card p-4 ring-2 ring-amber-300">
                <div className="flex items-start gap-3">
                  <Img src={r.photo} className="w-14 h-14 rounded-2xl shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[17px] truncate">{r.name}</p>
                    <a href={`tel:${r.phone}`} className="text-stone-500 text-[15px] inline-flex items-center gap-1" dir="ltr"><Phone className="w-3.5 h-3.5" />{r.phone}</a>
                    <p className="text-stone-500 text-[15px]">{vehicleLabel(r.vehicle)} · {fmtDate(r.createdAt)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {canManage && (
                    <Btn className="!min-h-[42px] text-[15px]" busy={reqBusy === r.id} onClick={() => acceptRequest(r)}><KeyRound className="w-4 h-4" />قبول وإنشاء دخول</Btn>
                  )}
                  <Btn variant="danger" className="!min-h-[42px] text-[15px]" disabled={reqBusy === r.id} onClick={() => rejectRequest(r)}>رفض</Btn>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="relative mb-4">
        <Search className="w-5 h-5 absolute right-4 top-1/2 -translate-y-1/2 text-stone-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر باسم الكابتن أو رقمه أو المتجر…" className="field pr-12" />
      </div>

      {loading ? <PageLoader /> : rows.length === 0 ? (
        <Empty icon={Bike} title="مفيش كباتن" text="المتاجر تضيف كباتنها من تطبيق التاجر، أو ضيفهم من هنا." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {rows.map((c) => {
            const off = c.is_active === false
            return (
              <div key={c.id} className={`card p-4 ${off ? 'opacity-60' : ''}`}>
                <div className="flex items-start gap-3">
                  <Img src={c.photo} label={c.name} emoji="🏍️" className="w-14 h-14 rounded-2xl shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[17px] truncate">{c.name}</p>
                    <a href={`tel:${c.phone}`} className="text-stone-500 text-[15px] inline-flex items-center gap-1" dir="ltr"><Phone className="w-3.5 h-3.5" />{c.phone}</a>
                    <p className="text-stone-500 text-[15px] inline-flex items-center gap-1.5 mt-0.5"><StoreIcon className="w-3.5 h-3.5" />{storeName(c.store_id)}</p>
                    <p className="text-stone-500 text-[15px]">{vehicleLabel(c.vehicle)}{c.crew_gid && c.user_id ? ' · كابتن خاص بالمتجر' : c.user_id ? ' · عنده دخول' : ''}</p>
                  </div>
                  <span className={`shrink-0 text-[13px] font-bold rounded-full px-2.5 py-1 ${off ? 'bg-stone-200 text-stone-700' : 'bg-primary text-white'}`}>{off ? 'موقوف' : 'شغال'}</span>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {!c.user_id && canManage && (
                    <Btn variant="soft" className="!min-h-[42px] text-[15px]" busy={loginBusy === c.id} onClick={() => createLogin(c)}>
                      <KeyRound className="w-4 h-4" />إنشاء دخول
                    </Btn>
                  )}
                  <Btn variant="outline" className="!min-h-[42px] text-[15px]" disabled={busy} onClick={() => toggle(c)}>
                    {off ? 'تشغيل' : 'إيقاف'}
                  </Btn>
                  <Btn variant="ghost" className="!min-h-[42px] !px-3 text-[15px]" onClick={() => startEdit(c)}><Pencil className="w-4 h-4" />تعديل</Btn>
                  <Btn variant="ghost" className="!min-h-[42px] !px-3 text-[15px] !text-red-600" onClick={() => setDel(c)}><Trash2 className="w-4 h-4" />حذف</Btn>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title={editing ? 'تعديل كابتن' : 'إضافة كابتن'}>
        <div className="space-y-3">
          <Field label="المتجر">
            <select className={`field ${errs.store_id ? '!border-red-500 ring-2 ring-red-200' : ''}`} value={form.store_id || ''} onChange={(e) => { setForm((f) => ({ ...f, store_id: e.target.value })); setErrs((p) => ({ ...p, store_id: '' })) }}>
              <option value="">اختار المتجر…</option>
              {(stores || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {errs.store_id && <p className="text-red-600 text-[15px] font-semibold mt-1">{errs.store_id}</p>}
          </Field>
          <Field label="اسم الكابتن">
            <input className={`field ${errs.name ? '!border-red-500 ring-2 ring-red-200' : ''}`} value={form.name || ''} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setErrs((p) => ({ ...p, name: '' })) }} />
            {errs.name && <p className="text-red-600 text-[15px] font-semibold mt-1">{errs.name}</p>}
          </Field>
          <Field label="رقم الموبايل">
            <input className={`field ${errs.phone ? '!border-red-500 ring-2 ring-red-200' : ''}`} value={form.phone || ''} dir="ltr" inputMode="numeric" placeholder="01xxxxxxxxx"
              onChange={(e) => { setForm((f) => ({ ...f, phone: e.target.value })); setErrs((p) => ({ ...p, phone: '' })) }} />
            {errs.phone && <p className="text-red-600 text-[15px] font-semibold mt-1">{errs.phone}</p>}
          </Field>
          <div>
            <span className="block font-bold text-[16px] mb-1.5 text-stone-800">وسيلة التوصيل</span>
            <div className="grid grid-cols-3 gap-2">
              {VEHICLES.map((v) => (
                <button key={v.id} type="button" onClick={() => setForm((f) => ({ ...f, vehicle: v.id }))}
                  className={`min-h-[46px] rounded-2xl font-bold text-[15px] transition ${form.vehicle === v.id ? 'bg-primary text-white' : 'bg-white border border-black/10 text-stone-700'}`}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>
          <ImageUpload label="صورة الكابتن (اختياري)" value={form.photo || ''} onChange={(url) => setForm((f) => ({ ...f, photo: url }))} />
          <Btn className="w-full" busy={busy} onClick={save}>حفظ</Btn>
        </div>
      </Sheet>

      <Sheet open={!!login} onClose={() => setLogin(null)} title="دخول الكابتن">
        <div className="space-y-3">
          <p className="text-[16px] leading-relaxed text-stone-700">الكابتن يدخل تطبيق الكابتن برقم موبايله:</p>
          <div className="rounded-2xl bg-secondary p-3 space-y-1">
            <p className="font-mono text-[17px]" dir="ltr">{login?.handle}</p>
            {login?.tempPassword && <p className="font-mono text-[17px] text-primary" dir="ltr">{login.tempPassword}</p>}
          </div>
          {login?.tempPassword && <Btn variant="soft" className="w-full" onClick={() => copy(`${login.handle}\n${login.tempPassword}`)}><Copy className="w-5 h-5" />نسخ البيانات</Btn>}
          <p className="text-stone-500 text-[15px] leading-relaxed">ابعت البيانات دي للكابتن. لو نسيتها، اعمله كلمة سر جديدة من «العملاء والكباتن».</p>
          <Btn className="w-full" onClick={() => setLogin(null)}>تمام</Btn>
        </div>
      </Sheet>

      <Confirm open={!!del} title="حذف الكابتن؟" text="الكابتن هيتشال من المتجر. لو عايز توقفه بس استخدم زرار «إيقاف»." confirmText="حذف" danger
        busy={busy} onClose={() => setDel(null)} onConfirm={remove} />
    </div>
  )
}
