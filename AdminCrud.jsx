import React, { useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { db } from '../../lib/db'
import { useLiveShared } from '../../lib/useLive'
import { Btn, Img, Sheet, Confirm, Field, Toggle, ImageUpload, Empty, PageLoader, toast } from '../../components/ui'
import { errText } from '../../shared'

// Generic add / edit / delete / activate list for admin-managed collections.
// fields: [{ key, label, type: 'text'|'number'|'bool'|'select'|'image'|'color'|'textarea', options?, hint?, required? }]
export default function AdminCrud({ collection, title, fields, order = 'sort', render, beforeSave, emptyText }) {
  const { data, loading } = useLiveShared(collection, { order })
  const [edit, setEdit] = useState(null)
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(false)

  const save = async (vals) => {
    setBusy(true)
    try {
      const d = beforeSave ? beforeSave(vals) : vals
      if (edit?.id) await db.updateShared(collection, edit.id, d)
      else await db.insertShared(collection, d, undefined, { visibleTo: 'public' })
      setEdit(null); toast('تم الحفظ ✓')
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  const toggleActive = async (row) => {
    try { await db.updateShared(collection, row.id, { is_active: !row.is_active }) } catch (e) { toast(errText(e)) }
  }
  const remove = async () => {
    setBusy(true)
    try { await db.deleteShared(collection, del.id); setDel(null); toast('تم الحذف') } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="font-display font-extrabold text-[26px] text-primary">{title}</h1>
        <Btn onClick={() => setEdit({})}><Plus className="w-5 h-5" />إضافة</Btn>
      </div>
      {loading ? <PageLoader /> : data.length === 0 ? <Empty title="لسه مفيش بيانات" text={emptyText} /> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {data.map((row) => (
            <div key={row.id} className={`card p-4 flex items-center gap-3 ${row.is_active === false ? 'opacity-60' : ''}`}>
              <div className="flex-1 min-w-0">{render(row)}</div>
              <div className="flex items-center gap-2 shrink-0">
                {'is_active' in row && (
                  <button onClick={() => toggleActive(row)} className={`min-h-[40px] px-3 rounded-full text-[16px] font-bold ${row.is_active ? 'bg-primary text-white' : 'bg-stone-200 text-stone-600'}`}>
                    {row.is_active ? 'مفعّل' : 'متوقف'}
                  </button>
                )}
                <button onClick={() => setEdit(row)} className="w-11 h-11 rounded-xl bg-white flex items-center justify-center" aria-label="تعديل"><Pencil className="w-4 h-4 text-primary" /></button>
                <button onClick={() => setDel(row)} className="w-11 h-11 rounded-xl bg-white flex items-center justify-center" aria-label="حذف"><Trash2 className="w-4 h-4 text-red-600" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'تعديل' : 'إضافة جديد'}>
        {edit && <CrudForm key={edit.id || 'new'} fields={fields} initial={edit} onSave={save} busy={busy} />}
      </Sheet>
      <Confirm open={!!del} title="حذف نهائي؟" text="العنصر ده هيتمسح نهائيًا. لو عايز توقفه بس، استخدم زرار التفعيل." confirmText="حذف" danger busy={busy} onClose={() => setDel(null)} onConfirm={remove} />
    </div>
  )
}

function CrudForm({ fields, initial, onSave, busy }) {
  const [v, setV] = useState(() => Object.fromEntries(fields.map((f) => [f.key, initial[f.key] ?? (f.type === 'bool' ? true : f.type === 'color' ? '#0F5132' : '')])))
  const [err, setErr] = useState('')
  const set = (k, val) => setV((p) => ({ ...p, [k]: val }))
  const submit = (e) => {
    e.preventDefault()
    for (const f of fields) {
      if (f.required && (v[f.key] === '' || v[f.key] == null)) return setErr(`املأ «${f.label}»`)
    }
    const out = {}
    for (const f of fields) out[f.key] = f.type === 'number' ? (v[f.key] === '' ? null : Number(v[f.key])) : f.type === 'bool' ? !!v[f.key] : typeof v[f.key] === 'string' ? v[f.key].trim() : v[f.key]
    setErr('')
    onSave(out)
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      {fields.map((f) => {
        if (f.type === 'bool') return <div key={f.key} className="card px-4"><Toggle label={f.label} checked={!!v[f.key]} onChange={(x) => set(f.key, x)} /></div>
        if (f.type === 'image') return <ImageUpload key={f.key} label={f.label} value={v[f.key]} onChange={(x) => set(f.key, x)} />
        return (
          <Field key={f.key} label={f.label} hint={f.hint}>
            {f.type === 'select' ? (
              <select className="field" value={v[f.key]} onChange={(e) => set(f.key, e.target.value)}>
                <option value="">اختار…</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea className="field min-h-[80px]" value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} />
            ) : f.type === 'color' ? (
              <div className="flex items-center gap-3">
                <input type="color" value={v[f.key] || '#0F5132'} onChange={(e) => set(f.key, e.target.value)} className="w-16 h-12 rounded-xl border border-black/10 bg-white" />
                <span className="font-mono" dir="ltr">{v[f.key]}</span>
              </div>
            ) : (
              <input className="field" type={f.type === 'number' ? 'number' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} dir={f.ltr ? 'ltr' : undefined} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
            )}
          </Field>
        )
      })}
      {err && <p className="text-red-600 font-semibold">{err}</p>}
      <Btn type="submit" busy={busy} className="w-full">حفظ</Btn>
    </form>
  )
}
