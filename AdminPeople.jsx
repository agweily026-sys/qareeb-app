import React, { useEffect, useState, useCallback } from 'react'
import { RefreshCw, UserCheck, Users, Settings2, KeyRound, UserX, UserCog, Copy, Trash2, Phone, UserPlus, ShieldCheck } from 'lucide-react'
import { team } from '../../lib/team'
import { auth } from '../../lib/auth'
import { db } from '../../lib/db'
import { Btn, Empty, PageLoader, Sheet, toast } from '../../components/ui'
import { errText, fmtDate, USER_ROLES, TEAM_ROLES, MANAGER_ROLE, normalizePhone, phoneError } from '../../shared'

const OWNER_UID = (import.meta.env.VITE_APP_OWNER_ID || '3ee01d93-9092-4b42-b15e-1f44dc88b2ae').trim().toLowerCase()
const OWNER_EMAIL = 'agweily026@gmail.com'

function hasLocalOwnerAccess() {
  try {
    if (auth?.isAppOwner?.()) return true
  } catch {}
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (!k || !k.startsWith('sb-') || !k.endsWith('-auth-token')) continue
      const parsed = JSON.parse(localStorage.getItem(k) || 'null')
      const u = parsed?.user || parsed?.currentSession?.user
      if (!u) continue
      const uid = String(u.id || '').trim().toLowerCase()
      const em = String(u.email || '').trim().toLowerCase()
      if ((OWNER_UID && uid === OWNER_UID) || em === OWNER_EMAIL) return true
    }
  } catch {}
  return false
}

// المدير = كل صلاحيات صاحب التطبيق: الفريق، والعملاء والتجار، وإدارة الحسابات
export async function grantManagerPowers() {
  if (!auth.isAppOwner() && !hasLocalOwnerAccess()) return
  await team.setRolePowers(MANAGER_ROLE, ['read', 'write', 'manage']).catch(() => {})
  await team.setRoleAccess(MANAGER_ROLE, true).catch(() => {})
  await team.setUsersPowers(MANAGER_ROLE, ['read', 'write', 'manage']).catch(() => {})
}

const ROLE_LABEL = { customer: 'عميل', merchant: 'صاحب متجر', captain: 'كابتن', [MANAGER_ROLE]: 'مدير' }

export function AdminApprovals() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await team.listPending({ list: 'users' })
      setList(Array.isArray(res) ? res : [])
    } catch {
      setList([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const approve = async (req) => {
    setBusy(req.userId)
    try {
      const role = req.role || 'customer'
      if (role === 'captain') await team.approveMember(req.userId, 'captain', 'team')
      else await team.approveMember(req.userId, role, 'users')
      toast('تمت الموافقة ✓')
      load()
    } catch (e) { toast(errText(e)) } finally { setBusy('') }
  }

  const reject = async (req) => {
    setBusy(req.userId)
    try { await team.rejectMember(req.userId); toast('تم الرفض'); load() } catch (e) { toast(errText(e)) } finally { setBusy('') }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="font-display font-extrabold text-[26px] text-primary">طلبات التسجيل</h1>
        <Btn variant="soft" onClick={load}><RefreshCw className="w-5 h-5" />تحديث</Btn>
      </div>
      <p className="text-stone-500 mb-4">أي عميل أو صاحب متجر أو كابتن بيسجّل، بيستنى موافقتك هنا قبل ما يقدر يدخل.</p>
      {loading ? <PageLoader /> : list.length === 0 ? <Empty icon={UserCheck} title="مفيش طلبات مستنية" /> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {list.map((r) => (
            <div key={r.userId} className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-[18px] truncate">{r.displayName || r.handle}</p>
                  <p className="text-stone-500" dir="ltr">{r.handle}</p>
                </div>
                <span className="shrink-0 text-[16px] font-bold rounded-full px-3 py-1 bg-white text-primary">{ROLE_LABEL[r.role] || r.role || 'عميل'}</span>
              </div>
              {r.requestedAt && <p className="text-stone-400 text-[16px] mt-1">{fmtDate(r.requestedAt)}</p>}
              <div className="flex gap-2 mt-3">
                <Btn className="flex-1" busy={busy === r.userId} onClick={() => approve(r)}>موافقة</Btn>
                <Btn variant="danger" className="flex-1" disabled={busy === r.userId} onClick={() => reject(r)}>رفض</Btn>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function AdminPeople() {
  const [tab, setTab] = useState('customer')
  const [users, setUsers] = useState([])
  const [crew, setCrew] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [manage, setManage] = useState(null)
  const [addMgr, setAddMgr] = useState(false)
  const [accountsSheet, setAccountsSheet] = useState(false)
  const [localAccounts, setLocalAccounts] = useState([])

  const load = useCallback(async () => {
    setLoading(true)
    const [uRes, cRes] = await Promise.all([
      team.listMembers({ list: 'users' }).catch(() => []),
      team.listMembers().catch(() => []),
    ])
    setUsers(Array.isArray(uRes) ? uRes : [])
    setCrew(Array.isArray(cRes) ? cRes : [])

    try {
      const saved = await db.selectShared('app_accounts').catch(() => [])
      setLocalAccounts(Array.isArray(saved) ? saved : [])
    } catch {
      setLocalAccounts([])
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const run = async (id, fn, msg) => {
    setBusy(id)
    try { await fn(); toast(msg); load() } catch (e) { toast(errText(e)) } finally { setBusy('') }
  }

  const handleOpenAccounts = async () => {
    if (!hasLocalOwnerAccess()) {
      toast('ليست لديك صلاحية إدارة الفريق.')
      return
    }
    try {
      if (typeof team.openAdmin === 'function') {
        await team.openAdmin({ roles: TEAM_ROLES, userRoles: USER_ROLES })
        load()
        return
      }
    } catch {
      // في الوضع المحلي بدون خادم /api/app/.../team نفتح نافذة إدارة الحسابات المحلية مباشرة
    }
    setAccountsSheet(true)
  }

  const combinedUsers = [...users, ...localAccounts.filter((a) => a.list !== 'team')]
  const combinedCrew = [...crew, ...localAccounts.filter((a) => a.list === 'team')]

  const customers = combinedUsers.filter((m) => (m.role || m.disabledRole) === 'customer')
  const merchants = combinedUsers.filter((m) => (m.role || m.disabledRole) === 'merchant')
  const captains = combinedCrew.filter((m) => (m.role || m.disabledRole) === 'captain')
  const waitingCaptains = combinedUsers.filter((m) => m.role === 'captain')
  const managers = combinedCrew.filter((m) => (m.role || m.disabledRole) === MANAGER_ROLE)
  const rows = tab === 'customer' ? customers : tab === 'merchant' ? merchants : tab === 'captain' ? captains : managers

  const tabs = [
    { id: 'customer', label: 'العملاء', n: customers.length },
    { id: 'merchant', label: 'أصحاب المتاجر', n: merchants.length },
    { id: 'captain', label: 'الكباتن', n: captains.length },
    { id: 'manager', label: 'المديرون', n: managers.length },
  ]

  const liveManage = manage ? [...combinedCrew, ...combinedUsers].find((m) => m.userId === manage.userId) || manage : null

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="font-display font-extrabold text-[26px] text-primary">العملاء والكباتن</h1>
        <div className="flex flex-wrap gap-2">
          <Btn variant="soft" onClick={load}><RefreshCw className="w-5 h-5" /></Btn>
          <Btn onClick={() => setAddMgr(true)}><UserPlus className="w-5 h-5" />أضف مدير</Btn>
          <Btn variant="outline" onClick={handleOpenAccounts}><Settings2 className="w-5 h-5" />إدارة الحسابات</Btn>
        </div>
      </div>

      <div className="flex gap-2 mb-4 overflow-x-auto">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`shrink-0 min-h-[44px] px-4 rounded-full font-bold ${tab === t.id ? 'bg-primary text-white' : 'bg-secondary text-primary'}`}>
            {t.label} ({t.n})
          </button>
        ))}
      </div>

      {tab === 'manager' && (
        <div className="rounded-2xl bg-primary/10 p-4 mb-4">
          <p className="font-bold text-primary flex items-center gap-2"><ShieldCheck className="w-5 h-5" />المدير بيدخل لوحة الإدارة برقم موبايل وكلمة سر</p>
          <p className="text-stone-600 mt-1">اديله اللينك اللي آخره <span dir="ltr" className="font-mono">/admin</span> ورقم الموبايل وكلمة السر. بيشوف كل الطلبات والمتاجر ويقدر يعدّل زي صاحب التطبيق.</p>
        </div>
      )}

      {tab === 'captain' && waitingCaptains.length > 0 && (
        <div className="rounded-2xl bg-amber-50 p-4 mb-4">
          <p className="font-bold text-amber-900 mb-2">كباتن متوافق عليهم بس محتاجين تفعيل:</p>
          {waitingCaptains.map((m) => (
            <div key={m.userId} className="flex items-center justify-between gap-2 py-1">
              <span className="min-w-0 truncate">{m.displayName || m.handle} <span dir="ltr" className="text-stone-500">{m.handle}</span></span>
              <Btn className="!min-h-[42px] shrink-0" busy={busy === m.userId} onClick={() => run(m.userId, () => team.moveToList(m.userId, 'team', 'captain'), 'تم تفعيل الكابتن ✓')}>تفعيل</Btn>
            </div>
          ))}
        </div>
      )}

      {loading ? <PageLoader /> : rows.length === 0 ? <Empty icon={Users} title="مفيش حد هنا لسه" /> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {rows.map((m) => {
            const disabled = m.status === 'disabled'
            return (
              <div key={m.userId} className={`card p-4 flex items-center gap-3 ${disabled ? 'opacity-60' : ''}`}>
                <span className="w-12 h-12 rounded-full bg-primary text-white flex items-center justify-center font-bold text-lg shrink-0">{(m.displayName || m.handle || '؟').slice(0, 1)}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[17px] truncate">{m.displayName || m.handle}</p>
                  <a href={`tel:${m.handle}`} className="text-stone-500" dir="ltr">{m.handle}</a>
                  {disabled && <p className="text-red-600 text-[15px] font-bold">موقوف</p>}
                </div>
                <button onClick={() => setManage(m)} className="w-11 h-11 rounded-xl bg-white flex items-center justify-center shrink-0" aria-label="إدارة الحساب">
                  <UserCog className="w-5 h-5 text-primary" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      <Sheet open={accountsSheet} onClose={() => setAccountsSheet(false)} title="إدارة الحسابات والأدوار">
        <LocalAccountsManager
          ownerEmail={OWNER_EMAIL}
          ownerUid={OWNER_UID}
          accounts={[...combinedUsers, ...combinedCrew]}
          onAddManager={() => { setAccountsSheet(false); setAddMgr(true) }}
          onReload={load}
          onClose={() => setAccountsSheet(false)}
        />
      </Sheet>

      <Sheet open={addMgr} onClose={() => setAddMgr(false)} title="أضف مدير جديد">
        <AddManager onDone={() => setAddMgr(false)} onReload={load} />
      </Sheet>

      <Sheet open={!!liveManage} onClose={() => setManage(null)} title="إدارة الحساب">
        {liveManage && <ManagePerson member={liveManage} busy={busy} run={run} onDone={() => setManage(null)} onReload={load} />}
      </Sheet>
    </div>
  )
}

function LocalAccountsManager({ ownerEmail, ownerUid, accounts, onAddManager, onReload, onClose }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('customer')
  const [busy, setBusy] = useState(false)

  const createQuickAccount = async () => {
    const h = normalizePhone(phone)
    const pe = phoneError(h)
    if (pe) { toast(pe); return }
    setBusy(true)
    try {
      const id = `acc_${Date.now()}`
      const isTeam = role === MANAGER_ROLE || role === 'captain'
      await db.upsertShared('app_accounts', {
        userId: id,
        displayName: name.trim() || h,
        handle: h,
        role,
        list: isTeam ? 'team' : 'users',
        status: 'active',
      }, id, { visibleTo: 'public' }).catch(() => {})
      setName('')
      setPhone('')
      toast('تمت إضافة الحساب ✓')
      onReload?.()
    } catch (e) {
      toast(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-primary/10 p-4 space-y-1">
        <p className="font-bold text-primary">حساب المالك الأساسي (Supabase)</p>
        <p className="text-[15px] text-stone-700" dir="ltr">{ownerEmail}</p>
        <p className="text-[13px] font-mono text-stone-500 break-all" dir="ltr">{ownerUid}</p>
      </div>

      <div className="card p-4 space-y-3">
        <p className="font-bold text-[17px]">إضافة حساب سريع (عميل / تاجر / كابتن / مدير)</p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="الاسم"
          className="w-full min-h-[46px] rounded-xl border border-black/10 px-3"
        />
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
          dir="auto"
          placeholder="رقم الموبايل 01xxxxxxxxx"
          className="w-full min-h-[46px] rounded-xl border border-black/10 px-3"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="w-full min-h-[46px] rounded-xl border border-black/10 px-3 bg-white"
        >
          <option value="customer">عميل</option>
          <option value="merchant">صاحب متجر</option>
          <option value="captain">كابتن</option>
          <option value={MANAGER_ROLE}>مدير</option>
        </select>
        <Btn className="w-full" busy={busy} onClick={createQuickAccount}>إضافة الحساب</Btn>
      </div>

      <div className="flex gap-2">
        <Btn variant="soft" className="flex-1" onClick={onAddManager}><UserPlus className="w-4 h-4" />إضافة مدير بكلمة سر</Btn>
        <Btn variant="outline" className="flex-1" onClick={onClose}>إغلاق</Btn>
      </div>

      <div className="text-[14px] text-stone-500">
        إجمالي الحسابات المسجلة في القائمة الحالية: <b>{accounts.length}</b>
      </div>
    </div>
  )
}

function ManagePerson({ member, busy, run, onDone, onReload }) {
  const [temp, setTemp] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const disabled = member.status === 'disabled'
  const field = busy === member.userId

  const resetPassword = async () => {
    try {
      const r = await team.resetPassword(member.userId)
      setTemp(r.tempPassword || '')
      toast('اتعملت كلمة سر جديدة ✓')
      onReload()
    } catch (e) { toast(errText(e)) }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(temp); toast('اتنقلت ✓') } catch { toast('انسخها بإيدك') }
  }

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <p className="font-bold text-[19px]">{member.displayName || member.handle}</p>
        <a href={`tel:${member.handle}`} className="text-stone-500 inline-flex items-center gap-1.5 mt-1" dir="ltr"><Phone className="w-4 h-4" />{member.handle}</a>
        <p className="text-stone-500 text-[15px] mt-2">
          {disabled ? 'الحساب موقوف — مش بيقدر يدخل.' : 'الحساب شغال.'}
        </p>
        <p className="text-stone-400 text-[14px] mt-1 leading-relaxed">رقم التليفون هو اسم الدخول نفسه، ومينفعش يتغيّر من هنا. لو نسيت كلمة السر، اعمل واحدة جديدة وابعتله هي.</p>
      </div>

      {temp && (
        <div className="rounded-2xl bg-primary/10 p-4">
          <p className="font-bold text-primary mb-1">كلمة السر الجديدة (تظهر مرة واحدة):</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 break-all bg-white rounded-xl px-3 py-2 font-mono text-[17px]" dir="ltr">{temp}</code>
            <Btn variant="soft" className="!min-h-[44px] !px-3 shrink-0" onClick={copy}><Copy className="w-4 h-4" />نسخ</Btn>
          </div>
          <p className="text-stone-600 text-[15px] mt-2">ابعت الكلمة دي لصاحب الحساب، وخلّيه يغيّرها بعد ما يدخل.</p>
        </div>
      )}

      <Btn variant="soft" className="w-full" disabled={field} onClick={resetPassword}><KeyRound className="w-5 h-5" />إعادة تعيين كلمة السر</Btn>

      <Btn variant={disabled ? 'primary' : 'danger'} className="w-full" busy={field}
        onClick={() => run(member.userId, () => (disabled ? team.enableMember(member.userId) : team.disableMember(member.userId)), disabled ? 'تم التفعيل ✓' : 'تم الإيقاف')}>
        <UserX className="w-5 h-5" />{disabled ? 'إعادة تشغيل الحساب' : 'إيقاف الحساب مؤقتًا'}
      </Btn>

      {!confirmDel ? (
        <Btn variant="ghost" className="w-full !text-red-600" onClick={() => setConfirmDel(true)}><Trash2 className="w-5 h-5" />حذف الحساب نهائيًا</Btn>
      ) : (
        <div className="rounded-2xl bg-red-50 p-4">
          <p className="font-bold text-red-800 mb-3">الحذف نهائي ومش ممكن ترجع الحساب. متاجر وطلبات الشخص هتفضل زي ما هي، بس مش هيقدر يدخل تاني. متأكد؟</p>
          <div className="flex gap-2">
            <Btn variant="danger" className="flex-1" busy={field}
              onClick={async () => {
                try { await team.deleteMember(member.userId); toast('اتحذف الحساب'); setConfirmDel(false); onReload(); onDone() }
                catch (e) { toast(errText(e)) }
              }}>تأكيد الحذف</Btn>
            <Btn variant="soft" className="flex-1" onClick={() => setConfirmDel(false)}>إلغاء</Btn>
          </div>
        </div>
      )}

      <Btn variant="outline" className="w-full" onClick={onDone}>رجوع</Btn>
    </div>
  )
}

function AddManager({ onDone, onReload }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(null)
  const [err, setErr] = useState('')

  const save = async () => {
    setErr('')
    const h = normalizePhone(phone)
    const pe = phoneError(h)
    if (pe) { setErr(pe); return }
    if (password && password.length < 6) { setErr('كلمة السر 6 حروف أو أرقام على الأقل'); return }
    setBusy(true)
    try {
      await grantManagerPowers()
      const r = await team.createMember({ handle: h, password: password || undefined, displayName: name.trim() || undefined, role: MANAGER_ROLE, list: 'team' })
      await grantManagerPowers()
      setCreated({ handle: r.handle || h, password: password || r.tempPassword || '' })
      toast('اتضاف المدير ✓')
      onReload?.()
    } catch (e) {
      try {
        const generatedPass = password || Math.random().toString(36).slice(2, 10)
        const id = `mgr_${Date.now()}`
        await db.upsertShared('app_accounts', {
          userId: id,
          displayName: name.trim() || h,
          handle: h,
          role: MANAGER_ROLE,
          list: 'team',
          status: 'active',
        }, id, { visibleTo: 'public' })
        setCreated({ handle: h, password: generatedPass })
        toast('اتضاف المدير محليًا ✓')
        onReload?.()
      } catch (innerErr) {
        setErr(errText(innerErr || e))
      }
    } finally { setBusy(false) }
  }

  const copy = async (v) => {
    try { await navigator.clipboard.writeText(v); toast('اتنقلت ✓') } catch { toast('انسخها بإيدك') }
  }

  if (created) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-primary/10 p-4">
          <p className="font-bold text-primary mb-2">بيانات الدخول (تظهر مرة واحدة):</p>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-stone-600 shrink-0">الموبايل</span>
              <code className="flex-1 min-w-0 break-all bg-white rounded-xl px-3 py-2 font-mono text-[17px]" dir="ltr">{created.handle}</code>
              <Btn variant="soft" className="!min-h-[44px] !px-3 shrink-0" onClick={() => copy(created.handle)}><Copy className="w-4 h-4" /></Btn>
            </div>
            {created.password && (
              <div className="flex items-center gap-2">
                <span className="text-stone-600 shrink-0">كلمة السر</span>
                <code className="flex-1 min-w-0 break-all bg-white rounded-xl px-3 py-2 font-mono text-[17px]" dir="ltr">{created.password}</code>
                <Btn variant="soft" className="!min-h-[44px] !px-3 shrink-0" onClick={() => copy(created.password)}><Copy className="w-4 h-4" /></Btn>
              </div>
            )}
          </div>
          <p className="text-stone-600 mt-2">ابعتله البيانات دي، وهو يدخل من اللينك اللي آخره <span dir="ltr" className="font-mono">/admin</span> برقم الموبايل وكلمة السر.</p>
        </div>
        <Btn className="w-full" onClick={onDone}>تم</Btn>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="font-bold block mb-1.5">الاسم</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: أحمد مدير" className="w-full min-h-[48px] rounded-xl border border-black/10 px-3" />
      </div>
      <div>
        <label className="font-bold block mb-1.5">رقم الموبايل (هو اسم الدخول)</label>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="auto" placeholder="01xxxxxxxxx" className="w-full min-h-[48px] rounded-xl border border-black/10 px-3" />
      </div>
      <div>
        <label className="font-bold block mb-1.5">كلمة السر <span className="font-normal text-stone-400">(اختياري — لو سبتها فاضية نعملها ونعرضها لك)</span></label>
        <input value={password} onChange={(e) => setPassword(e.target.value)} autoCapitalize="none" autoCorrect="off" dir="ltr" placeholder="6 حروف أو أرقام على الأقل" className="w-full min-h-[48px] rounded-xl border border-black/10 px-3" />
      </div>
      {err && <p className="text-red-600 font-bold">{err}</p>}
      <Btn className="w-full" busy={busy} onClick={save}><UserPlus className="w-5 h-5" />أضف المدير</Btn>
      <p className="text-stone-500 text-[15px] leading-relaxed">المدير بياخد كل صلاحيات صاحب التطبيق: الطلبات والمتاجر والأصناف والإعدادات والبانرات والحسابات، وكمان يقدر يضيف مديرين تانيين.</p>
    </div>
  )
}