import React, { useEffect, useState } from 'react'
import { ShieldCheck, Info, EyeOff, DoorOpen, DoorClosed, ShoppingBag, UserX, UserCheck, Image as ImageIcon, FileText } from 'lucide-react'
import { db } from '../../lib/db'
import { team } from '../../lib/team'
import { Btn, Spinner, Toggle, toast } from '../../components/ui'
import { errText } from '../../shared'
import BrandSettings from '../../components/BrandSettings'
import { SoundToggle, PushEnable } from '../../components/Notifications'
import { optimizeOldImages, fmtKb } from '../../imageOptimize'

// One switch: phone-number confirmation on the sign-up screen.
// OFF by default — nothing is stored until the admin flips it.
export default function AdminSettings() {
  const [row, setRow] = useState(null)
  const [busy, setBusy] = useState(false)

  const [approveBusy, setApproveBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [policy, setPolicy] = useState({})
  const [policyBusy, setPolicyBusy] = useState('')
  const [imgBusy, setImgBusy] = useState(false)
  const [imgRes, setImgRes] = useState(null)

  // التسجيل للكل: مفتوح (عميل / تاجر / كابتن يعملوا حساب) أو مقفول (الحسابات بتتعمل من الإدارة بس)
  const [regOpen, setRegOpen] = useState(null)
  const [regBusy, setRegBusy] = useState(false)
  useEffect(() => {
    team.config().then((c) => setRegOpen((c?.signup?.signup || 'invite') !== 'invite')).catch(() => setRegOpen(null))
  }, [])
  const flipReg = async (next) => {
    setRegBusy(true)
    try {
      const mode = next ? (row?.customer_auto_approve !== false ? 'anyone' : 'approval') : 'invite'
      await team.setSignup({ signup: mode, signupRoles: ['customer', 'merchant', 'captain'], defaultRole: 'customer' })
      await db.upsertShared('settings', { registration_open: next }, 'main', { visibleTo: 'public' }).catch(() => {})
      setRegOpen(next)
      setRow((r) => ({ ...(r || {}), registration_open: next }))
      toast(next ? 'التسجيل اتفتح للكل ✓' : 'التسجيل اتقفل ✓')
    } catch (e) { toast(errText(e)) } finally { setRegBusy(false) }
  }

  useEffect(() => {
    db.getShared('settings', 'main').then((r) => setRow(r || {})).catch(() => setRow({}))
    db.selectShared('policies').then((rows) => {
      const next = {}
      for (const p of rows || []) next[p.id] = p.body || ''
      setPolicy((prev) => ({ ...prev, ...next }))
    }).catch(() => {})
  }, [])

  // موافقة تلقائية على العميل + مزاج تفعيل التسجيل نفسه
  const autoApprove = row?.customer_auto_approve !== false
  const flipAutoApprove = async (next) => {
    setApproveBusy(true)
    try {
      await db.upsertShared('settings', { customer_auto_approve: next }, 'main', { visibleTo: 'public' })
      if (regOpen !== false) await team.setSignup({ signup: next ? 'anyone' : 'approval', signupRoles: ['customer', 'merchant', 'captain'], defaultRole: 'customer' }).catch(() => {})
      setRow((r) => ({ ...(r || {}), customer_auto_approve: next }))
      toast(next ? 'العميل بيدخل على طول بعد التسجيل' : 'طلبات العملاء بقت تستنى موافقتك')
    } catch (e) { toast(errText(e)) } finally { setApproveBusy(false) }
  }

  const googleOn = row?.google_customer_login === true
  const flipGoogle = async (next) => {
    setGoogleBusy(true)
    try {
      await db.upsertShared('settings', { google_customer_login: next }, 'main', { visibleTo: 'public' })
      setRow((r) => ({ ...(r || {}), google_customer_login: next }))
      toast(next ? 'زرار Google ظهر في تسجيل العميل' : 'زرار Google اتشال من تسجيل العميل')
    } catch (e) { toast(errText(e)) } finally { setGoogleBusy(false) }
  }

  const bannerMode = row?.banner_mode === 'static' ? 'static' : 'popup'
  const bannerPosition = ['top', 'bottom', 'center'].includes(row?.banner_position) ? row.banner_position : 'center'
  const bannerDelay = [3, 5, 10].includes(Number(row?.banner_delay)) ? Number(row.banner_delay) : 3
  const saveBanner = async (patch) => {
    try {
      await db.upsertShared('settings', patch, 'main', { visibleTo: 'public' })
      setRow((r) => ({ ...(r || {}), ...patch }))
      toast('تم الحفظ ✓')
    } catch (e) { toast(errText(e)) }
  }

  const savePolicy = async (id) => {
    setPolicyBusy(id)
    try {
      await db.upsertShared('policies', { body: policy[id] || '' }, id, { visibleTo: 'public' })
      toast('تم حفظ السياسات ✓')
    } catch (e) { toast(errText(e)) } finally { setPolicyBusy('') }
  }

  const otpOn = !!row?.otp_required
  const blockAll = !!row?.orders_blocked_all
  const [blockBusy, setBlockBusy] = useState(false)

  const flipBlock = async (next) => {
    setBlockBusy(true)
    try {
      await db.upsertShared('settings', { orders_blocked_all: next }, 'main', { visibleTo: 'public' })
      setRow((r) => ({ ...(r || {}), orders_blocked_all: next }))
      toast(next ? 'الطلبات بقت مخفية عن كل المتاجر' : 'الطلبات رجعت تظهر لأصحاب المتاجر')
    } catch (e) {
      toast(errText(e))
    } finally { setBlockBusy(false) }
  }

  const multiOn = !!row?.multi_store_cart
  const [multiBusy, setMultiBusy] = useState(false)
  const flipMulti = async (next) => {
    setMultiBusy(true)
    try {
      await db.upsertShared('settings', { multi_store_cart: next }, 'main', { visibleTo: 'public' })
      setRow((r) => ({ ...(r || {}), multi_store_cart: next }))
      toast(next ? 'العميل يقدر يطلب من كذا متجر في نفس السلة' : 'السلة رجعت متجر واحد بس')
    } catch (e) {
      toast(errText(e))
    } finally { setMultiBusy(false) }
  }

  // سطر «حذف الحساب» في صفحة حسابي — شغال افتراضيًا
  const deleteLinkOn = row?.delete_account_link !== false
  const [delBusy, setDelBusy] = useState(false)
  const flipDeleteLink = async (next) => {
    setDelBusy(true)
    try {
      await db.upsertShared('settings', { delete_account_link: next }, 'main', { visibleTo: 'public' })
      setRow((r) => ({ ...(r || {}), delete_account_link: next }))
      toast(next ? 'سطر «حذف الحساب» ظهر في صفحة حسابي' : 'سطر «حذف الحساب» اتشال من صفحة حسابي')
    } catch (e) {
      toast(errText(e))
    } finally { setDelBusy(false) }
  }

  const flip = async (next) => {
    setBusy(true)
    try {
      await db.upsertShared('settings', { otp_required: next }, 'main', { visibleTo: 'public' })
      setRow((r) => ({ ...(r || {}), otp_required: next }))
      toast(next ? 'تم تشغيل تأكيد رقم الهاتف' : 'تم إيقاف تأكيد رقم الهاتف')
    } catch (e) {
      toast(errText(e))
    } finally { setBusy(false) }
  }

  // تحسين الصور القديمة اللي مرفوعة على التطبيق: نسخة أخف وأسرع في التحميل
  const runImageOptimize = async () => {
    setImgBusy(true)
    setImgRes(null)
    try {
      const r = await optimizeOldImages()
      setImgRes(r)
      toast(r.done > 0 ? `اتحسنت ${r.done} صورة ✓` : 'كل الصور خفيفة خلاص')
    } catch (e) {
      toast(errText(e))
    } finally { setImgBusy(false) }
  }

  if (row === null) return <div className="py-14 flex justify-center"><Spinner className="w-8 h-8" /></div>

  return (
    <div>
      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">التسجيل للكل</h1>
      <p className="text-stone-500 mb-4">افتح أو اقفل عمل حسابات جديدة في التطبيق.</p>
      <div className={`card p-5 mb-8 border-2 ${regOpen === false ? 'border-amber-300' : 'border-primary/20'}`}>
        <div className="flex items-start gap-3">
          <span className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${regOpen === false ? 'bg-amber-100' : 'bg-secondary'}`}>
            {regOpen === false ? <DoorClosed className="w-6 h-6 text-amber-800" /> : <DoorOpen className="w-6 h-6 text-primary" />}
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">فتح التسجيل وإغلاقه</p>
            <p className="text-stone-500 text-[16px] mt-1 leading-relaxed">
              لما يكون مفتوح، أي حد يقدر يعمل حساب عميل أو تاجر أو كابتن. ولما تقفله، صفحة التسجيل بتقول «التسجيل مقفول حاليًا»، والحسابات الموجودة بتفضل تدخل عادي، والإدارة لسه تقدر تضيف حسابات بنفسها.
            </p>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-black/5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-[16px] font-bold text-stone-700">الحالة الحالية</span>
            <span className={`text-[16px] font-bold rounded-full px-3 py-1 ${regOpen === null ? 'bg-stone-200 text-stone-600' : regOpen ? 'bg-primary text-white' : 'bg-amber-100 text-amber-900'}`}>
              {regOpen === null ? '…' : regOpen ? 'مفتوح للكل' : 'مقفول'}
            </span>
          </div>
          <Btn className="w-full" variant={regOpen ? 'outline' : undefined} busy={regBusy} disabled={regOpen === null} onClick={() => flipReg(!regOpen)}>
            {regOpen ? <><DoorClosed className="w-5 h-5" />اقفل التسجيل</> : <><DoorOpen className="w-5 h-5" />افتح التسجيل للكل</>}
          </Btn>
        </div>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">هوية التطبيق</h1>
      <p className="text-stone-500 mb-4">غيّر اسم التطبيق واللوجو واللون والخط.</p>
      <BrandSettings row={row} />

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">صور التطبيق</h1>
      <p className="text-stone-500 mb-4">تحسين الصور القديمة المرفوعة على التطبيق: بتتصغّر وتتضغط وبتفضل بنفس الشكل، وبتحمّل أسرع على الموبايل.</p>
      <div className="card p-5 mb-8">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0"><ImageIcon className="w-6 h-6 text-primary" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">ضغط الصور القديمة</p>
            <p className="text-stone-500 text-[16px] mt-1 leading-relaxed">
              بتمر على صور المنتجات ولوجوهات المتاجر والبانرات وصور الأقسام، وبتستبدل كل صورة بنسخة أخف. الصور الجديدة اللي بتترفع بتتصغّر لوحدها.
            </p>
          </div>
        </div>
        {imgRes && (
          <div className="mt-4 rounded-2xl bg-primary/5 text-primary p-3 text-[15px] font-semibold leading-relaxed">
            اتحسنت {imgRes.done} صورة · اتخطت {imgRes.skipped + imgRes.failed} · اتوفّر {fmtKb(Math.max(0, imgRes.before - imgRes.after))}
          </div>
        )}
        <Btn className="w-full mt-4" busy={imgBusy} onClick={runImageOptimize}>
          {imgBusy ? 'جاري التحسين…' : 'تحسين الصور القديمة دلوقتي'}
        </Btn>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">الإشعارات</h1>
      <p className="text-stone-500 mb-4">صوت التنبيه وإشعارات الموبايل للإدارة على الجهاز ده.</p>
      <div className="space-y-3 mb-8">
        <SoundToggle />
        <div className="card p-4"><PushEnable /></div>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">طلبات المتاجر</h1>
      <p className="text-stone-500 mb-4">التحكم في ظهور الطلبات لأصحاب المتاجر. لمتجر واحد: من «المتاجر» ← زرار «إخفاء الطلبات» على المتجر.</p>
      <div className="card p-5 mb-8">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0"><EyeOff className="w-6 h-6 text-primary" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">إخفاء الطلبات عن كل المتاجر</p>
            <p className="text-stone-500 text-[16px] mt-1 leading-relaxed">
              لما يكون شغال، أي طلب جديد بيوصل للإدارة بس وصاحب المتجر مش بيشوفه، والإدارة هي اللي بتقبل أو ترفض وتبعت للكباتن من «الطلبات».
            </p>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-black/5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-[16px] font-bold text-stone-700">الحالة الحالية</span>
            <span className={`text-[16px] font-bold rounded-full px-3 py-1 ${blockAll ? 'bg-amber-100 text-amber-900' : 'bg-primary text-white'}`}>{blockAll ? 'مخفية عن المتاجر' : 'ظاهرة للمتاجر'}</span>
          </div>
          <Toggle checked={blockAll} onChange={flipBlock} label={blockBusy ? 'جاري الحفظ…' : 'تشغيل / إيقاف'} />
        </div>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">السلة</h1>
      <p className="text-stone-500 mb-4">التحكم في إن العميل يجمع منتجات من كذا متجر.</p>
      <div className="card p-5 mb-8">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0"><ShoppingBag className="w-6 h-6 text-primary" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">الطلب من كل المتاجر في نفس السلة</p>
            <p className="text-stone-500 text-[16px] mt-1 leading-relaxed">
              لما يكون شغال، العميل يقدر يضيف من أي عدد متاجر ويأكد مرة واحدة. كل متجر بيوصله طلبه لوحده برسوم توصيله وكابتنه.
              ولما يكون مقفول، السلة متجر واحد بس زي الأول.
            </p>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-black/5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-[16px] font-bold text-stone-700">الحالة الحالية</span>
            <span className={`text-[16px] font-bold rounded-full px-3 py-1 ${multiOn ? 'bg-primary text-white' : 'bg-stone-200 text-stone-700'}`}>{multiOn ? 'كذا متجر' : 'متجر واحد'}</span>
          </div>
          <Toggle checked={multiOn} onChange={flipMulti} label={multiBusy ? 'جاري الحفظ…' : 'تشغيل / إيقاف'} />
        </div>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">حذف الحساب</h1>
      <p className="text-stone-500 mb-4">التحكم في وصول العميل لصفحة طلب حذف حسابه من «حسابي».</p>
      <div className="card p-5 mb-8">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center shrink-0"><UserX className="w-6 h-6 text-red-700" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">سطر «حذف الحساب» في صفحة حسابي</p>
            <p className="text-stone-500 text-[16px] mt-1 leading-relaxed">
              لما يكون شغال، العميل بيلاقي سطر «حذف الحساب» في صفحة حسابي وبيفتح استمارة طلب الحذف.
              ولما يكون مقفول، السطر بيختفي من صفحة حسابي بس — اللينك المباشر اللي حاططه في Google Play بيفضل شغال.
            </p>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-black/5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-[16px] font-bold text-stone-700">الحالة الحالية</span>
            <span className={`text-[16px] font-bold rounded-full px-3 py-1 ${deleteLinkOn ? 'bg-primary text-white' : 'bg-stone-200 text-stone-700'}`}>{deleteLinkOn ? 'ظاهر' : 'مخفي'}</span>
          </div>
          <Toggle checked={deleteLinkOn} onChange={flipDeleteLink} label={delBusy ? 'جاري الحفظ…' : 'تشغيل / إيقاف'} />
        </div>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">الموافقة على العملاء</h1>
      <p className="text-stone-500 mb-4">هل العميل يدخل على طول بعد التسجيل، ولا طلبه يستنى موافقتك؟</p>
      <div className="card p-5 mb-8">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0"><UserCheck className="w-6 h-6 text-primary" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">الموافقة التلقائية على انضمام العملاء</p>
            <p className="text-stone-500 text-[16px] mt-1 leading-relaxed">
              لما تكون شغالة، العميل بيسجل ويدخل على طول. ولما تقفلها، طلب انضمام العميل بييجي في «الموافقات» وتوافق عليه الأول.
            </p>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-black/5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-[16px] font-bold text-stone-700">الحالة الحالية</span>
            <span className={`text-[16px] font-bold rounded-full px-3 py-1 ${autoApprove ? 'bg-primary text-white' : 'bg-amber-100 text-amber-900'}`}>{autoApprove ? 'دخول على طول' : 'بعد موافقتك'}</span>
          </div>
          <Toggle checked={autoApprove} onChange={flipAutoApprove} label={approveBusy ? 'جاري الحفظ…' : 'تشغيل / إيقاف'} />
        </div>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">تسجيل الدخول</h1>
      <p className="text-stone-500 mb-4">طرق دخول العميل للتطبيق.</p>
      <div className="card p-5 mb-8">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0"><ShieldCheck className="w-6 h-6 text-primary" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">تسجيل الدخول بحساب Google للعميل</p>
            <p className="text-stone-500 text-[16px] mt-1 leading-relaxed">
              لما تكون شغالة، بيظهر زرار «التسجيل بحساب Google» في شاشة تسجيل العميل بس. ولما تقفلها الزرار بيختفي خالص. مش بتأثر على التاجر ولا الكابتن.
            </p>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-black/5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-[16px] font-bold text-stone-700">الحالة الحالية</span>
            <span className={`text-[16px] font-bold rounded-full px-3 py-1 ${googleOn ? 'bg-primary text-white' : 'bg-stone-200 text-stone-700'}`}>{googleOn ? 'ظاهر للعميل' : 'مخفي'}</span>
          </div>
          <Toggle checked={googleOn} onChange={flipGoogle} label={googleBusy ? 'جاري الحفظ…' : 'تشغيل / إيقاف'} />
        </div>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">البانرات</h1>
      <p className="text-stone-500 mb-4">مكان كل بانر وطريقة عرضه ووقته وعدد مرات ظهوره بتتظبط لكل بانر من تبويب «البانرات».</p>
      <div className="card p-5 mb-8 space-y-4">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0"><ImageIcon className="w-6 h-6 text-primary" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">وقت ظهور البانر المنبثق</p>
            <p className="text-stone-500 text-[16px] mt-1">بعد كام ثانية من دخول العميل للصفحة.</p>
          </div>
        </div>

        <div>
          <p className="sr-only">وقت الظهور</p>
          <div className="grid grid-cols-3 gap-2">
            {[3, 5, 10].map((s) => (
              <button key={s} onClick={() => saveBanner({ banner_delay: s })}
                className={`min-h-[48px] rounded-2xl font-bold text-[15px] ${bannerDelay === s ? 'bg-primary text-white' : 'bg-white border border-black/10 text-stone-700'}`}>بعد {s} ثواني</button>
            ))}
          </div>
        </div>
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">سياسات الاستخدام</h1>
      <p className="text-stone-500 mb-4">النص اللي بيظهر في صفحة سياسات العميل وصفحة سياسات التاجر.</p>
      <div className="space-y-4 mb-8">
        {[{ id: 'customer', label: 'سياسات العميل' }, { id: 'merchant', label: 'سياسات التاجر' }].map((p) => (
          <div key={p.id} className="card p-4">
            <p className="font-bold text-[17px] flex items-center gap-2 mb-2"><FileText className="w-5 h-5 text-primary" />{p.label}</p>
            <textarea className="field min-h-[160px] text-[15px] leading-relaxed" value={policy[p.id] ?? ''}
              onChange={(e) => setPolicy((prev) => ({ ...prev, [p.id]: e.target.value }))} />
            <Btn className="w-full mt-2" busy={policyBusy === p.id} onClick={() => savePolicy(p.id)}>حفظ {p.label}</Btn>
          </div>
        ))}
      </div>

      <h1 className="font-display font-extrabold text-[26px] text-primary mb-1">إعدادات التسجيل</h1>
      <p className="text-stone-500 mb-4">التحكم في خطوات تسجيل الحساب الجديد للعملاء وأصحاب المتاجر والكباتن.</p>

      <div className="card p-5">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-primary" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-[18px]">تفعيل تأكيد رقم الهاتف</p>
            <p className="text-stone-500 text-[16px] mt-1 leading-relaxed">
              لما يكون شغال، صفحة التسجيل بتعرض حقل «كود تأكيد رقم الهاتف» وزرار «إرسال الكود»، والتسجيل مابيكملش غير لما الكود يتأكد.
              ولما يكون مقفول، الحقل مش بيظهر والتسجيل بيكمل عادي.
            </p>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-black/5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-[16px] font-bold text-stone-700">الحالة الحالية</span>
            <span className={`text-[16px] font-bold rounded-full px-3 py-1 ${otpOn ? 'bg-primary text-white' : 'bg-stone-200 text-stone-700'}`}>
              {otpOn ? 'شغال' : 'مقفول'}
            </span>
          </div>
          <Toggle checked={otpOn} onChange={flip} label={busy ? 'جاري الحفظ…' : 'تشغيل / إيقاف'} />
        </div>

        <div className="mt-4 rounded-2xl bg-[#fff8ec] border border-[#f0d9ae] p-4 flex gap-2.5">
          <Info className="w-5 h-5 shrink-0 text-[#7a5410] mt-0.5" />
          <p className="text-[16px] leading-relaxed text-[#7a5410]">
            إرسال كود الـSMS لسه مش متفعّل. طول ما الزرار شغال، أي حد جديد مش هيقدر يكمّل التسجيل —
            سيب الزرار مقفول لحد ما نجهّز إرسال الأكواد.
          </p>
        </div>
      </div>
    </div>
  )
}
