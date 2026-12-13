import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, UserX, CheckCircle2, Trash2, Archive } from 'lucide-react'
import { db } from '../../lib/db'
import { PAGE, errText } from '../../shared'
import { Field, Btn } from '../../components/ui'

export default function DeleteAccount() {
  const navigate = useNavigate()
  const goBack = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate('/', { replace: true }))
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (!name.trim()) return setErr('اكتب اسمك')
    if (phone.replace(/\D/g, '').length < 8) return setErr('اكتب رقم تليفون صحيح')
    setBusy(true)
    try {
      await db.insertShared('deletion_requests', {
        name: name.trim(),
        phone: phone.trim(),
        reason: reason.trim(),
        status: 'pending',
      }, undefined, { groupId: 'key:account-deletion', visibleTo: 'creator-and-admin' })
      setSent(true)
    } catch (e2) {
      setErr(errText(e2, 'مقدرناش نبعت الطلب، حاول تاني'))
    } finally { setBusy(false) }
  }

  return (
    <div className={PAGE}>
      <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] md:pt-8 space-y-4">
        <button onClick={goBack} className="min-h-[44px] inline-flex items-center gap-1.5 text-primary font-bold">
          <ArrowRight className="w-5 h-5" /> رجوع
        </button>

        <div className="gloss rounded-[26px] p-6 md:p-8 rise">
          <div className="inline-flex w-14 h-14 rounded-2xl bg-primary items-center justify-center">
            <UserX className="w-7 h-7 text-white" />
          </div>
          <h1 className="font-display font-extrabold text-[26px] md:text-[32px] text-primary mt-3">طلب حذف الحساب والبيانات</h1>
          <p className="text-stone-600 mt-2 text-[16px] md:text-[17px] leading-relaxed">
            لو عايز تحذف حسابك في تطبيق قريب وكل بياناتك المرتبطة بيه، املى الاستمارة دي وهنحذف حسابك خلال 30 يوم.
          </p>
        </div>

        {sent ? (
          <div className="card p-6 text-center">
            <CheckCircle2 className="w-14 h-14 text-primary mx-auto" />
            <p className="font-display font-extrabold text-[20px] text-primary mt-3 leading-relaxed">
              تم استلام طلبك، وهنحذف حسابك وبياناتك خلال 30 يوم، وهنبلغك برسالة.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="card p-5 space-y-4">
            <Field label="الاسم">
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك بالكامل" autoComplete="name" />
            </Field>
            <Field label="رقم التليفون">
              <input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01xxxxxxxxx" inputMode="numeric" dir="ltr" autoComplete="tel" />
            </Field>
            <Field label="سبب الحذف (اختياري)">
              <textarea className="field min-h-[96px] py-3" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="اكتب السبب لو حابب" />
            </Field>
            {err && <p className="text-[16px] font-bold text-red-700 bg-red-50 rounded-xl px-3 py-2">{err}</p>}
            <Btn type="submit" className="w-full" busy={busy}>إرسال طلب الحذف</Btn>
          </form>
        )}

        <section className="card p-5">
          <h2 className="font-display font-extrabold text-[20px] text-primary flex items-center gap-2 mb-2">
            <Trash2 className="w-5 h-5 shrink-0" /> البيانات اللي بتتحذف
          </h2>
          <ul className="list-disc pr-5 space-y-1 text-[16px] md:text-[17px] leading-relaxed text-stone-700">
            <li>الاسم</li>
            <li>رقم التليفون</li>
            <li>العنوان</li>
            <li>الموقع</li>
            <li>سجل الطلبات</li>
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="font-display font-extrabold text-[20px] text-primary flex items-center gap-2 mb-2">
            <Archive className="w-5 h-5 shrink-0" /> البيانات اللي بنحتفظ بيها للضرورة القانونية
          </h2>
          <p className="text-[16px] md:text-[17px] leading-relaxed text-stone-700">
            سجلات الدفع الكاش لمدة 90 يوم وبعدين بتتحذف تلقائيا.
          </p>
        </section>
      </div>
    </div>
  )
}
