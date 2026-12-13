import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { useLiveShared } from '../../lib/useLive'
import { Spinner } from '../../components/ui'
import { PAGE, useBrand } from '../../shared'

// نصوص افتراضية — الإدارة تقدر تعدّلها من لوحة التحكم (سياسات الاستخدام)
const FALLBACK = {
  customer: {
    title: 'سياسات الاستخدام — العملاء',
    body: [
      'بنقدّم خدمة توصيل الطلبات من المتاجر والصيدليات والمطاعم القريبة منك. باستخدامك التطبيق إنت موافق على السياسات دي.',
      'الحساب: رقم الموبايل المصري هو اسم الدخول، ولازم يكون رقم صحيح ملكك. إنت مسؤول عن أي طلب يتحط من حسابك.',
      'الطلب والتوصيل: بتحتاج تحدد موقعك قبل تأكيد أي طلب. الكابتن بيوصل على العنوان والموقع اللي إنت حددتهم، فلو العنوان غلط ممكن الطلب يتأخر أو مايوصلش.',
      'الدفع: الدفع كاش عند الاستلام. الإجمالي الظاهر في الطلب هو اللي بتدفعه للكابتن (سعر الطلب + رسوم التوصيل).',
      'تأكيد الاستلام: بعد ما الكابتن يسلّمك الطلب، لازم تأكد الاستلام من صفحة الطلب. لو ما أكدتش، الإدارة بتتابع الطلب معاك.',
      'التقييم: بعد الاستلام تقدر تقيّم الكابتن من 1 لـ 5 نجوم. التقييم بيظهر للكابتن ومش بيأثر على سعر أي طلب.',
      'الإلغاء: المتجر يقدر يرفض الطلب لأي سبب، وساعتها الطلب بيتلغي ومش بتتدفع حاجة.',
      'الخصوصية: رقمك وعنوانك وموقعك بيوصلوا للمتجر والكابتن والإدارة عشان يوصّلوا الطلب بس.',
      'حذف الحساب: تقدر تطلب حذف حسابك من صفحة «حسابي» أو من صفحة حذف الحساب، والإدارة بتنفّذ الطلب.',
    ],
  },
  merchant: {
    title: 'سياسات التاجر',
    body: [
      'التطبيق بيجمع المتاجر القريبة من العملاء في مكان واحد. سياسات التاجر دي بتنظم شغل متجرك جوه التطبيق.',
      'التسجيل: بتسجّل متجرك ببيانات صحيحة (اسم، تليفون، عنوان، وموقع على الخريطة). المتجر من غير موقع مش بيظهر للعملاء.',
      'الطلبات: لما يوصلك طلب، اضغط «استلام الطلب» عشان تجهزه. لو رفضت الطلب بيتلغي والعميل بيتبلغ.',
      'الكباتن: تقدر تضيف كباتن متجرك (اسم، رقم، صورة، وسيلة التوصيل) وتختار تبعت الطلب لكابتن معيّن أو لكل كباتنك.',
      'الأسعار: إنت المسؤول عن أسعار منتجاتك وتوافرها. المنتج غير المتاح لازم تقفله.',
      'رسوم التوصيل: بتتحدد من إعدادات متجرك (مجانًا / مبلغ ثابت / حسب المنطقة) وبتظهر للعميل قبل ما يطلب.',
      'الالتزام: ممنوع بيع منتجات ممنوعة قانونًا أو منتهية الصلاحية. الإدارة تقدر توقف أي متجر يخالف.',
      'الاشتراك: المتاجر الخاصة ليها فترة تجريبية أو اشتراك شهري، وبتختفي من عند العملاء أول ما الاشتراك يخلص.',
      'الخصوصية: بيانات عملائك بتستخدم للتوصيل بس، وممنوع تستخدمها في أي غرض تاني.',
    ],
  },
}

export default function Policies({ kind = 'customer', backTo }) {
  const navigate = useNavigate()
  const brand = useBrand()
  const { data, loading } = useLiveShared('policies', {})
  const row = (data || []).find((r) => r.id === kind)
  const fallback = FALLBACK[kind] || FALLBACK.customer
  const title = row?.title || fallback.title
  const body = (row?.body || '').trim() || fallback.body.join('\n\n')
  const paragraphs = body.split(/\n{2,}/).filter(Boolean)

  return (
    <div className={PAGE}>
      <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] md:pt-8">
        <div className="flex items-center gap-2">
          <button onClick={() => (backTo ? navigate(backTo) : navigate(-1))}
            className="w-11 h-11 rounded-full bg-secondary flex items-center justify-center" aria-label="رجوع">
            <ArrowRight className="w-5 h-5" />
          </button>
          <h1 className="font-display font-extrabold text-[24px] text-primary leading-tight">{title}</h1>
        </div>

        <div className="gloss rounded-[26px] p-5 md:p-7 mt-4">
          <div className="flex items-center gap-2 text-primary font-bold">
            <ShieldCheck className="w-5 h-5" /> {brand.name}
          </div>
          {loading ? (
            <div className="py-10 flex justify-center"><Spinner className="w-7 h-7" /></div>
          ) : (
            <div className="mt-3 space-y-3">
              {paragraphs.map((p, i) => (
                <p key={i} className="text-[17px] leading-relaxed text-stone-700 whitespace-pre-line">{p}</p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
