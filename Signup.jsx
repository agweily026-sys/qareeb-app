import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UserPlus, ShieldCheck, Info, PhoneCall, KeyRound, ArrowRight, CheckCircle2, Check, Smartphone } from 'lucide-react'
import { team } from '../../lib/team'
import { auth } from '../../lib/auth'
import { useLiveShared } from '../../lib/useLive'
import { Btn, Field, Sheet, Spinner, toast } from '../../components/ui'
import { openCustomerLogin } from '../../components/CustomerLogin'
import { PAGE, USER_ROLES, errText, useAppSettings, normalizePhone, phoneError, brandName, useGoogleCustomerLogin, useCustomerAutoApprove } from '../../shared'

const ROLE_OPTS = [
  { name: 'customer', label: 'تسجيل عميل', hint: 'أطلب من المتاجر' },
  { name: 'merchant', label: 'تسجيل تاجر', hint: 'أضيف متجري' },
]

function Err({ text }) {
  if (!text) return null
  return <p className="text-red-600 text-[15px] font-semibold mt-1.5 leading-snug">{text}</p>
}
const fieldCls = (bad) => `field ${bad ? '!border-red-500 ring-2 ring-red-200' : ''}`

export default function Signup() {
  const navigate = useNavigate()
  const settings = useAppSettings()
  const googleOn = useGoogleCustomerLogin()
  const autoApprove = useCustomerAutoApprove()
  const { data: ctas } = useLiveShared('ctas', { order: 'sort' })
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('customer')
  const [agree, setAgree] = useState(false)
  const [code, setCode] = useState('')
  const [codeNote, setCodeNote] = useState('')
  const [otpVerified, setOtpVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errs, setErrs] = useState({})
  const [pending, setPending] = useState(false)
  const [signupMode, setSignupMode] = useState(null) // null = still loading
  const [forgotOpen, setForgotOpen] = useState(false)
  const [googleAsk, setGoogleAsk] = useState(false)
  const [googleName, setGoogleName] = useState('')
  const [googleBusy, setGoogleBusy] = useState(false)

  const otpOn = !!settings.otp_required
  const supportTel = (ctas || []).find((c) => c.is_active && /^tel:/i.test(c.link || ''))

  useEffect(() => {
    team.config()
      .then((c) => setSignupMode(c?.signup?.signup || 'invite'))
      .catch(() => setSignupMode('invite'))
  }, [])

  const sendCode = () => {
    setCodeNote('إرسال كود الـSMS لسه مش متفعّل في التطبيق. الإدارة تقدر توقف تأكيد الرقم من لوحة الإدارة لحد ما نجهّز الإرسال.')
  }

  const validate = () => {
    const e = {}
    if (name.trim().length < 2) e.name = 'اكتب اسمك (حرفين على الأقل)'
    const pErr = phoneError(phone)
    if (pErr) e.phone = pErr
    if (password.length < 6) e.password = 'كلمة السر لازم تكون 6 حروف أو أرقام على الأقل'
    if (otpOn && !otpVerified) e.code = 'اكتب كود التأكيد الأول'
    setErrs(e)
    return Object.keys(e).length === 0
  }

  const submit = async (e) => {
    e?.preventDefault?.()
    if (!validate()) return
    if (!agree) return setErrs({ policy: 'لازم توافق على السياسات الأول' })

    const cleanPhone = normalizePhone(phone)
    setBusy(true)
    try {
      const r = await team.signUp({ handle: cleanPhone, password, displayName: name.trim(), role })
      if (r?.pending) { setPending(true); return }
      toast('تم إنشاء الحساب ✓')
      // التاجر يروح على طول لتطبيق التاجر عشان يسجّل متجره
      navigate(role === 'merchant' ? '/merchant' : '/', { replace: true })
    } catch (e2) {
      const txt = `${e2?.code || ''} ${e2?.message || ''} ${e2?.say || ''}`
      if (e2?.status === 409 || /EXIST|TAKEN|CONFLICT|registered|مستخدم|مسجل|مكرر/i.test(txt)) {
        setErrs({ phone: 'الرقم ده مسجل قبل كده' })
      } else {
        setErrs({ form: errText(e2, 'مقدرناش نعمل الحساب، حاول تاني') })
      }
    } finally { setBusy(false) }
  }

  // تسجيل الدخول بحساب جوجل — للعميل بس، والإدارة تقدر تقفله
  const googleSignIn = async () => {
    setGoogleBusy(true)
    try {
      const u = await auth.signIn({ appName: brandName(), userRoles: USER_ROLES, ownerSignIn: false })
      if (!u) return
      const member = await team.currentMember().catch(() => null)
      if (member?.role === 'customer') { toast('أهلاً بيك ✓'); navigate('/', { replace: true }); return }
      setGoogleName(u.displayName || '')
      setGoogleAsk(true)
    } catch (e2) {
      toast(errText(e2, 'مقدرناش نكمل الدخول بجوجل'))
    } finally { setGoogleBusy(false) }
  }

  // بعد الدخول بجوجل: رقم التليفون مطلوب عشان التوصيل، وبيه بيتم حساب العميل
  const googleComplete = async () => {
    const e = {}
    if (googleName.trim().length < 2) e.gname = 'اكتب اسمك'
    const pErr = phoneError(phone)
    if (pErr) e.phone = pErr
    if (password.length < 6) e.password = 'اختار كلمة سر 6 حروف أو أرقام على الأقل'
    setErrs(e)
    if (Object.keys(e).length) return
    if (!agree) return setErrs({ policy: 'لازم توافق على السياسات الأول' })
    setGoogleBusy(true)
    try {
      await team.signUp({ handle: normalizePhone(phone), password, displayName: googleName.trim(), role: 'customer' })
      toast('تم إنشاء حسابك ✓')
      navigate('/', { replace: true })
    } catch (e2) {
      const txt = `${e2?.code || ''} ${e2?.message || ''} ${e2?.say || ''}`
      if (e2?.status === 409 || /EXIST|TAKEN|CONFLICT|registered|مستخدم|مسجل/i.test(txt)) setErrs({ phone: 'الرقم ده مسجل قبل كده' })
      else setErrs({ form: errText(e2, 'مقدرناش نكمل الحساب') })
    } finally { setGoogleBusy(false) }
  }

  const openSignIn = async () => {
    const r = await openCustomerLogin()
    if (r) navigate('/', { replace: true })
  }

  if (pending) {
    return (
      <div className={PAGE}>
        <div className="max-w-xl mx-auto px-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] md:pt-10">
          <div className="gloss rounded-[26px] p-7 text-center rise">
            <CheckCircle2 className="w-16 h-16 text-primary mx-auto" />
            <h1 className="font-display font-extrabold text-[24px] text-primary mt-4">طلبك وصل</h1>
            <p className="text-[17px] leading-relaxed text-stone-600 mt-2">
              حسابك مستني موافقة الإدارة. أول ما يتوافق عليه هتقدر تدخل برقم تليفونك وكلمة السر.
            </p>
            <Btn className="w-full mt-6" onClick={() => navigate('/', { replace: true })}>رجوع للتصفح</Btn>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={PAGE}>
      <div className="max-w-xl mx-auto px-4 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] md:pt-8">
        <button onClick={() => navigate(-1)} className="mb-3 min-h-[44px] inline-flex items-center gap-1.5 text-primary font-bold">
          <ArrowRight className="w-5 h-5" /> رجوع
        </button>

        <div className="gloss rounded-[26px] p-5 md:p-7 rise">
          <div className="text-center mb-5">
            <div className="inline-flex w-14 h-14 rounded-2xl bg-primary items-center justify-center">
              <UserPlus className="w-7 h-7 text-white" />
            </div>
            <h1 className="font-display font-extrabold text-[26px] text-primary mt-3">تسجيل حساب جديد</h1>
            <p className="text-stone-500 mt-1">
              {autoApprove ? `أهلاً بيك في ${brandName()}.` : `كل حسابات ${brandName()} بتتفتح بعد موافقة الإدارة.`}
            </p>
          </div>

          {signupMode === 'invite' ? (
            <div className="rounded-2xl bg-[#fff8ec] border border-[#f0d9ae] p-4">
              <p className="font-bold text-[16px] text-[#7a5410] flex items-center gap-2"><Info className="w-5 h-5" />التسجيل مقفول حاليًا</p>
              <p className="text-[16px] text-[#7a5410]/90 mt-1 leading-relaxed">التسجيل مش مفتوح من الإدارة لسه. لو عندك حساب، سجّل دخول، أو كلّم الإدارة تفتح التسجيل.</p>
              <Btn className="w-full mt-4" onClick={openSignIn}>تسجيل الدخول</Btn>
            </div>
          ) : signupMode === null ? (
            <div className="py-10 flex justify-center"><Spinner className="w-8 h-8" /></div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {/* نوع الحساب: عميل أو تاجر بس — الكابتن بيتضاف من المتجر أو الإدارة */}
              <div>
                <span className="block font-bold text-[16px] mb-1.5 text-stone-800">نوع الحساب</span>
                <div className="grid grid-cols-2 gap-2">
                  {ROLE_OPTS.map((r) => {
                    const on = role === r.name
                    return (
                      <button key={r.name} type="button" onClick={() => setRole(r.name)}
                        className={`min-h-[62px] rounded-2xl px-2 py-2 text-center transition ${on ? 'bg-primary text-white shadow-md' : 'bg-white border border-black/10 text-stone-700 hover:border-primary/30'}`}>
                        <span className="block font-bold text-[16px] leading-tight">{r.label}</span>
                        <span className={`block text-[15px] mt-0.5 ${on ? 'text-white/80' : 'text-stone-500'}`}>{r.hint}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <Field label="الاسم">
                <input className={fieldCls(errs.name)} value={name} onChange={(e) => { setName(e.target.value); setErrs((p) => ({ ...p, name: '' })) }} placeholder="اسمك بالكامل" autoComplete="name" />
                <Err text={errs.name} />
              </Field>

              <Field label="رقم الموبايل">
                <input className={fieldCls(errs.phone)} value={phone}
                  onChange={(e) => { setPhone(e.target.value); setErrs((p) => ({ ...p, phone: '' })) }}
                  placeholder="01xxxxxxxxx" inputMode="numeric" dir="ltr" autoComplete="tel" />
                <Err text={errs.phone} />
              </Field>

              <Field label="كلمة السر" hint="6 حروف أو أرقام على الأقل">
                <input className={fieldCls(errs.password)} value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrs((p) => ({ ...p, password: '' })) }}
                  type="password" placeholder="••••••" autoComplete="new-password" />
                <Err text={errs.password} />
              </Field>

              {otpOn && (
                <div className="rounded-2xl bg-[#f2f8f4] border border-primary/15 p-4 space-y-3">
                  <p className="font-bold text-[16px] text-primary flex items-center gap-2"><ShieldCheck className="w-5 h-5" />كود تأكيد رقم الموبايل</p>
                  <div className="flex gap-2">
                    <input className={fieldCls(errs.code)} value={code} onChange={(e) => { setCode(e.target.value); setOtpVerified(false) }} placeholder="كود التأكيد" inputMode="numeric" dir="ltr" />
                    <Btn type="button" variant="outline" className="shrink-0" onClick={sendCode}><KeyRound className="w-5 h-5" />إرسال الكود</Btn>
                  </div>
                  <Err text={errs.code} />
                  {codeNote && <p className="text-[16px] leading-relaxed text-[#7a5410] bg-[#fff8ec] rounded-xl p-3">{codeNote}</p>}
                  <p className="text-[16px] text-stone-600">التسجيل مش هيكمل قبل ما الكود يتأكد.</p>
                </div>
              )}

              {/* الموافقة على السياسات — لازم تتعلّم قبل التسجيل */}
              <div className={`rounded-2xl border p-4 ${errs.policy ? 'border-red-400 bg-red-50/60' : 'border-black/10 bg-white'}`}>
                <button type="button" onClick={() => { setAgree((v) => !v); setErrs((p) => ({ ...p, policy: '' })) }}
                  className="flex items-start gap-3 text-right w-full min-h-[44px]">
                  <span className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${agree ? 'bg-primary border-primary text-white' : 'border-stone-300 bg-white'}`}>
                    {agree && <Check className="w-4 h-4" />}
                  </span>
                  <span className="font-bold text-[16px] text-stone-800 leading-snug">أوافق على سياسات الاستخدام</span>
                </button>
                <button type="button" onClick={() => navigate(role === 'merchant' ? '/policies/merchant' : '/policies/customer')}
                  className="mt-2 mr-9 inline-flex min-h-[40px] items-center text-[15px] font-bold text-primary underline underline-offset-4">
                  اطلع على السياسات
                </button>
                <Err text={errs.policy} />
              </div>

              {errs.form && <p className="text-[16px] font-bold text-red-700 bg-red-50 rounded-xl px-3 py-2">{errs.form}</p>}

              <Btn type="submit" className="w-full" busy={busy} disabled={!agree}>
                {role === 'merchant' ? 'إنشاء حساب التاجر' : 'إنشاء الحساب'}
              </Btn>
              {!agree && <p className="text-center text-[15px] font-semibold text-amber-800">لازم توافق على السياسات الأول</p>}

              {googleOn && role === 'customer' && (
                <div className="pt-1">
                  <div className="flex items-center gap-3 my-1">
                    <span className="h-px flex-1 bg-black/10" />
                    <span className="text-[14px] text-stone-400 font-bold">أو</span>
                    <span className="h-px flex-1 bg-black/10" />
                  </div>
                  <button type="button" onClick={googleSignIn} disabled={googleBusy}
                    className="w-full min-h-[52px] rounded-2xl bg-white border-2 border-black/10 font-bold text-[16px] text-stone-800 flex items-center justify-center gap-2 hover:border-primary/40 disabled:opacity-50">
                    {googleBusy ? <Spinner className="w-5 h-5" /> : <GoogleMark />}
                    التسجيل بحساب Google
                  </button>
                </div>
              )}

              <div className="pt-1 space-y-2">
                <button type="button" onClick={openSignIn} className="w-full min-h-[48px] rounded-2xl bg-secondary text-primary font-bold text-[16px] hover:bg-[#e8ece9]">
                  عندك حساب؟ سجل دخول
                </button>
                <button type="button" onClick={() => setForgotOpen(true)} className="w-full min-h-[48px] text-stone-600 font-bold text-[16px] underline underline-offset-4">
                  نسيت كلمة السر؟
                </button>
                <p className="text-center text-[15px] leading-relaxed text-stone-500 pt-1">
                  بياناتك بتستخدم للتوصيل بس — اقرأ{' '}
                  <button type="button" onClick={() => navigate('/policies/customer')} className="text-primary font-bold underline underline-offset-4">
                    سياسات الاستخدام
                  </button>
                </p>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* إكمال الحساب بعد الدخول بجوجل */}
      <Sheet open={googleAsk} onClose={() => setGoogleAsk(false)} title="كمّل حسابك كعميل">
        <div className="space-y-3">
          <div className="rounded-2xl bg-primary/5 p-3 flex gap-2 text-[16px] leading-relaxed text-primary font-semibold">
            <Smartphone className="w-5 h-5 shrink-0 mt-0.5" />
            <span>دخلت بحساب جوجل ✓ — فاضل رقم الموبايل عشان نوصلك طلبك، وهو كمان اسم الدخول بتاعك.</span>
          </div>
          <Field label="الاسم">
            <input className={fieldCls(errs.gname)} value={googleName} onChange={(e) => { setGoogleName(e.target.value); setErrs((p) => ({ ...p, gname: '' })) }} />
            <Err text={errs.gname} />
          </Field>
          <Field label="رقم الموبايل">
            <input className={fieldCls(errs.phone)} value={phone} onChange={(e) => { setPhone(e.target.value); setErrs((p) => ({ ...p, phone: '' })) }} placeholder="01xxxxxxxxx" inputMode="numeric" dir="ltr" />
            <Err text={errs.phone} />
          </Field>
          <Field label="كلمة السر" hint="هتستخدمها لو حبيت تدخل من غير جوجل">
            <input className={fieldCls(errs.password)} value={password} onChange={(e) => { setPassword(e.target.value); setErrs((p) => ({ ...p, password: '' })) }} type="password" placeholder="••••••" />
            <Err text={errs.password} />
          </Field>
          <div className={`rounded-2xl border p-3 ${errs.policy ? 'border-red-400 bg-red-50/60' : 'border-black/10'}`}>
            <button type="button" onClick={() => { setAgree((v) => !v); setErrs((p) => ({ ...p, policy: '' })) }} className="flex items-start gap-3 text-right w-full min-h-[44px]">
              <span className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 ${agree ? 'bg-primary border-primary text-white' : 'border-stone-300 bg-white'}`}>
                {agree && <Check className="w-4 h-4" />}
              </span>
              <span className="font-bold text-[16px] text-stone-800">أوافق على سياسات الاستخدام</span>
            </button>
            <Err text={errs.policy} />
          </div>
          {errs.form && <p className="text-[16px] font-bold text-red-700 bg-red-50 rounded-xl px-3 py-2">{errs.form}</p>}
          <Btn className="w-full" busy={googleBusy} disabled={!agree} onClick={googleComplete}>كمّل الحساب</Btn>
        </div>
      </Sheet>

      <Sheet open={forgotOpen} onClose={() => setForgotOpen(false)} title="نسيت كلمة السر؟">
        <div className="space-y-3">
          <p className="text-[17px] leading-relaxed text-stone-700">
            إعادة تعيين كلمة السر بتتعمل عن طريق الإدارة. كلّمنا برقم تليفونك واسمك، والإدارة هتظبطلك كلمة سر جديدة تقدر تدخل بيها.
          </p>
          {supportTel ? (
            <a href={supportTel.link} className="min-h-[52px] rounded-2xl bg-primary text-white font-bold flex items-center justify-center gap-2">
              <PhoneCall className="w-5 h-5" /> اتصل بالإدارة
            </a>
          ) : (
            <p className="text-[16px] text-stone-500">الإدارة هتضيف رقم الدعم في التطبيق قريب.</p>
          )}
          <Btn variant="soft" className="w-full" onClick={() => setForgotOpen(false)}>تمام</Btn>
        </div>
      </Sheet>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.2 13.6 17.6 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-2.8-.4-4.1H24v8.1h12.5c-.3 2.1-1.6 5.2-4.6 7.3l7.6 5.9c4.5-4.2 6.6-10.3 6.6-17.2z" />
      <path fill="#FBBC05" d="M10.4 28.7A14.6 14.6 0 0 1 9.6 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.6-5.8l-7.6-5.9c-2 1.4-4.8 2.4-8 2.4-6.4 0-11.8-4.1-13.6-9.8l-7.8 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  )
}
