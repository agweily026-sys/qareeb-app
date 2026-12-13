import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ShieldCheck, Mail, MapPin, ReceiptText, Users, Lock, Clock, Baby, RefreshCw } from 'lucide-react'
import { PAGE, useBrand } from '../../shared'

// بيانات التواصل بخصوص الخصوصية — يتغيّر من هنا بس
const PRIVACY_EMAIL = 'agweily97@gmail.com'
const UPDATED = 'نوفمبر ٢٠٢٦'

function Section({ icon: Icon, title, children }) {
  return (
    <section className="card p-5">
      <h2 className="font-display font-extrabold text-[20px] text-primary flex items-center gap-2 mb-2">
        {Icon && <Icon className="w-5 h-5 shrink-0" />}
        {title}
      </h2>
      <div className="text-[16px] md:text-[17px] leading-relaxed text-stone-700 space-y-2">{children}</div>
    </section>
  )
}

export default function Privacy({ backTo = '/' }) {
  const navigate = useNavigate()
  // Opened straight from a link (no history inside the app) → go to that app's home
  const goBack = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(backTo, { replace: true }))
  const brand = useBrand()
  const app = brand.name || 'التطبيق'

  return (
    <div className={PAGE}>
      <div className="max-w-3xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] md:pt-8 space-y-4">
        <button onClick={goBack} className="min-h-[44px] inline-flex items-center gap-1.5 text-primary font-bold">
          <ArrowRight className="w-5 h-5" /> رجوع
        </button>

        <div className="gloss rounded-[26px] p-6 md:p-8 rise">
          <div className="inline-flex w-14 h-14 rounded-2xl bg-primary items-center justify-center">
            <ShieldCheck className="w-7 h-7 text-white" />
          </div>
          <h1 className="font-display font-extrabold text-[26px] md:text-[32px] text-primary mt-3">سياسة الخصوصية</h1>
          <p className="text-stone-600 mt-2 text-[16px] md:text-[17px] leading-relaxed">
            الصفحة دي بتوضّح إيه البيانات اللي {app} بيجمعها، وليه بيجمعها، ومين بيشوفها، وإزاي تقدر تطلب حذفها.
            إحنا بنجمع أقل قدر ممكن من البيانات، وبس اللي محتاجينه عشان نوصّل الطلب أو نحجز الميعاد.
          </p>
          <p className="text-stone-500 text-[15px] mt-2">آخر تحديث: {UPDATED}</p>
        </div>

        <Section icon={ReceiptText} title="البيانات اللي بنجمعها">
          <p>لما تعمل طلب أو تحجز ميعاد، بناخد:</p>
          <ul className="list-disc pr-5 space-y-1">
            <li>اسمك ورقم تليفونك، عشان المتجر أو العيادة يكلّموك والكابتن يوصّل الطلب.</li>
            <li>العنوان والحي والمحافظة، عشان نعرف نوصّل الطلب فين.</li>
            <li>تفاصيل الطلب: الأصناف، الكميات، الإجمالي، والملاحظات اللي تكتبها.</li>
            <li>لو في قسم الصيدليات: أسماء الأدوية وصورة الروشتة اللي ترفعها.</li>
            <li>لو في قسم حجز المواعيد: سبب الزيارة واليوم اللي يناسبك.</li>
          </ul>
          <p>ولو انت صاحب متجر، بناخد كمان بيانات المتجر: الاسم، العنوان، رقم التليفون، وصور المتجر والأصناف.</p>
        </Section>

        <Section icon={Lock} title="صور الروشتة — حماية أعلى">
          <p>
            صورة الروشتة بتتحفظ بشكل خاص، ومش بيشوفها غير الصيدلية اللي بعتّلها الطلب والإدارة. مش بتظهر لأي عميل تاني،
            ومش بتتحط في أي مكان عام جوه التطبيق.
          </p>
          <p>بنجمع الروشتة لسبب واحد بس: إن الصيدلية تقراها وتكتب لك السعر.</p>
        </Section>

        <Section icon={MapPin} title="الموقع على الخريطة">
          <p>
            التطبيق بيطلب إذن الموقع عشان يحدّد أقرب المتاجر ويسهّل تحديد مكان التوصيل. مش بناخد موقعك غير لما توافق،
            ولو رفضت الإذن، تقدر تكمّل عادي وتكتب عنوانك بنفسك. مفيش تتبّع لموقعك في الخلفية.
          </p>
        </Section>

        <Section icon={Users} title="مين بيشوف بياناتك">
          <p>بيانات الطلب بتوصل للأطراف اللي محتاجة الطلب عشان يتم:</p>
          <ul className="list-disc pr-5 space-y-1">
            <li>المتجر أو الصيدلية أو العيادة اللي انت طلبت منها.</li>
            <li>الكابتن اللي بيوصّل الطلب، وبيشوف الاسم والتليفون والعنوان وقت التوصيل بس.</li>
            <li>إدارة التطبيق، للمتابعة وحل أي مشكلة.</li>
          </ul>
          <p>مفيش بيع أو تأجير لبياناتك، ومفيش مشاركة مع جهات إعلانية.</p>
        </Section>

        <Section icon={ReceiptText} title="الدفع">
          <p>
            الدفع كاش عند الاستلام. التطبيق مش بيطلب منك رقم كارت ولا بيانات بنكية، فمفيش أي بيانات دفع محفوظة عندنا.
          </p>
        </Section>

        <Section icon={Lock} title="حاجات بتتحفظ على جهازك">
          <p>
            السلة والمحافظة اللي تختارها بيتحفظوا على جهازك انت بس، عشان تلاقيهم زي ما هما لما ترجع تفتح التطبيق.
            تقدر تمسحهم في أي وقت من إعدادات المتصفح.
          </p>
        </Section>

        <Section icon={Clock} title="مدة الحفظ">
          <p>
            بنحفظ بيانات الطلبات والحجوزات عشان تقدر تتابع طلباتك وتعمل إعادة طلب. ولو طلبت حذف حسابك، بنمسح بياناتك
            الشخصية اللي مش لازمة لأغراض المحاسبة أو لحل نزاع قائم.
          </p>
        </Section>

        <Section icon={Users} title="حقوقك">
          <p>تقدر في أي وقت تطلب:</p>
          <ul className="list-disc pr-5 space-y-1">
            <li>تشوف نسخة من البيانات اللي محفوظة عنك.</li>
            <li>تصحّح اسمك أو رقمك أو عنوانك.</li>
            <li>تحذف حسابك وبياناتك الشخصية.</li>
          </ul>
          <p>ابعت الطلب على الإيميل اللي تحت، وهنرد عليك في أقرب وقت.</p>
        </Section>

        <Section icon={Baby} title="الأطفال">
          <p>التطبيق موجه للمستخدمين فوق ١٨ سنة، ومش بنجمع بيانات أطفال بشكل متعمد.</p>
        </Section>

        <Section icon={RefreshCw} title="تحديث السياسة">
          <p>
            لو حصل تغيير في السياسة دي، هنحدّث الصفحة دي والتاريخ اللي فوق. استمرارك في استخدام {app} بعد التحديث
            معناه إنك موافق على النسخة الجديدة.
          </p>
        </Section>

        <div className="gloss rounded-[26px] p-5 md:p-6">
          <h2 className="font-display font-extrabold text-[20px] text-primary flex items-center gap-2 mb-2">
            <Mail className="w-5 h-5" /> تواصل معانا
          </h2>
          <p className="text-[16px] md:text-[17px] leading-relaxed text-stone-700">
            أي سؤال أو طلب بخصوص بياناتك، كلّمنا على الإيميل ده:
          </p>
          <a
            href={`mailto:${PRIVACY_EMAIL}`}
            className="mt-3 min-h-[52px] rounded-2xl bg-primary text-white font-bold flex items-center justify-center gap-2 px-4 select-text text-[16px] break-all"
            dir="ltr"
          >
            <Mail className="w-5 h-5 shrink-0" />{PRIVACY_EMAIL}
          </a>
        </div>
      </div>
    </div>
  )
}
