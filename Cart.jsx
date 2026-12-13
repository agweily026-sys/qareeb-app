import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Minus, ShoppingBag, Trash2, Bike, Store, X } from 'lucide-react'
import { useLiveShared } from '../../lib/useLive'
import { Img, Btn, Empty, Confirm } from '../../components/ui'
import { PAGE, egp, useCart, cartStore, cartTotal, cartGroups, fixedDeliveryFee, zoneFeeRange, deliveryLabel, deliveryType, useMultiStoreCart } from '../../shared'

// رسوم توصيل متجر واحد: مبلغ معروف، أو مدى (حسب الحي)، أو مش معروف
function storeFeeInfo(store, zones) {
  // حسب المسافة: المبلغ بيتحسب بعد ما العميل يحدد موقعه
  if (deliveryType(store) === 'distance') return { fee: null, min: null, max: null }
  const fixed = fixedDeliveryFee(store)
  if (fixed != null) return { fee: fixed, min: fixed, max: fixed }
  const r = zoneFeeRange(store, zones)
  if (!r) return { fee: null, min: null, max: null }
  return { fee: r.min === r.max ? r.min : null, min: r.min, max: r.max }
}

export default function Cart() {
  const cart = useCart()
  const nav = useNavigate()
  const multi = useMultiStoreCart()
  const [clearOpen, setClearOpen] = useState(false)
  const { data: stores } = useLiveShared('stores')
  const { data: zones } = useLiveShared('zones')

  const groups = cartGroups(cart)
  const subtotal = cartTotal(cart)
  const infos = groups.map((g) => storeFeeInfo(stores.find((s) => s.id === g.id), zones))
  const allKnown = infos.every((f) => f.fee != null)
  const allRange = infos.every((f) => f.min != null)
  const feeSum = allKnown ? infos.reduce((s, f) => s + f.fee, 0) : null
  const minSum = allRange ? infos.reduce((s, f) => s + f.min, 0) : null
  const maxSum = allRange ? infos.reduce((s, f) => s + f.max, 0) : null
  const tooMany = !multi && groups.length > 1

  return (
    <div className={PAGE}>
      <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] md:pt-8">
        <div className="flex items-center justify-between">
          <h1 className="font-display font-extrabold text-[28px] text-primary">السلة</h1>
          {cart.items.length > 0 && (
            <button onClick={() => setClearOpen(true)} className="min-h-[44px] px-3 rounded-xl text-red-600 font-bold flex items-center gap-1.5 hover:bg-red-50">
              <Trash2 className="w-4 h-4" />تفضية
            </button>
          )}
        </div>

        {cart.items.length === 0 ? (
          <Empty icon={ShoppingBag} title="السلة فاضية" text={multi ? 'تقدر تضيف من أكتر من متجر في نفس السلة' : 'اختار متجر وضيف اللي محتاجه'}>
            <Link to="/"><Btn>تصفح المتاجر</Btn></Link>
          </Empty>
        ) : (
          <>
            {groups.length > 1 && (
              <p className="mt-1 text-stone-500">سلتك فيها <b className="text-primary">{groups.length} متاجر</b> — كل متجر بيوصلك طلبه لوحده.</p>
            )}
            {tooMany && (
              <div className="rounded-2xl bg-amber-50 text-amber-900 p-4 mt-3 font-semibold leading-relaxed">
                الطلب من أكتر من متجر في نفس السلة موقوف دلوقتي. سيب متجر واحد بس (شيل الباقي بعلامة ✕) عشان تكمل.
              </div>
            )}

            <div className="mt-4 space-y-5">
              {groups.map((g, gi) => {
                const store = stores.find((s) => s.id === g.id)
                const gSub = cartTotal(g)
                return (
                  <section key={g.id}>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <Link to={`/store/${g.id}`} className="min-w-0 flex items-center gap-2 font-bold text-[18px] text-primary hover:underline">
                        <Store className="w-5 h-5 shrink-0" /><span className="break-words">{g.name}</span>
                      </Link>
                      {groups.length > 1 && (
                        <button onClick={() => cartStore.removeStore(g.id)} className="w-11 h-11 rounded-xl text-stone-500 hover:bg-red-50 hover:text-red-600 flex items-center justify-center shrink-0" aria-label={`شيل ${g.name}`}>
                          <X className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                    <div className="space-y-3">
                      {g.items.map((i) => (
                        <div key={i.id} className="card p-3 flex items-center gap-3">
                          <Img src={i.image} label={i.name} className="w-16 h-16 rounded-2xl shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-[17px] break-words">{i.name}</p>
                            <p className="text-primary font-bold">{egp(i.price * i.qty)}</p>
                          </div>
                          <div className="flex items-center gap-1 bg-white rounded-2xl p-1 shrink-0">
                            <button onClick={() => cartStore.setQty(i.id, i.qty + 1)} className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center" aria-label="زيادة"><Plus className="w-4 h-4" /></button>
                            <span className="w-7 text-center font-bold text-[17px]">{i.qty}</span>
                            <button onClick={() => cartStore.setQty(i.id, i.qty - 1)} className="w-10 h-10 rounded-xl bg-secondary text-primary flex items-center justify-center" aria-label="نقص"><Minus className="w-4 h-4" /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                    {groups.length > 1 && (
                      <div className="flex justify-between text-[16px] text-stone-600 mt-2 px-1">
                        <span>{egp(gSub)}</span>
                        <span className="inline-flex items-center gap-1.5"><Bike className="w-4 h-4 text-primary" />توصيل {deliveryLabel(store, zones)}</span>
                      </div>
                    )}
                    {gi < groups.length - 1 && <div className="border-b border-black/5 mt-4" />}
                  </section>
                )
              })}
            </div>

            <div className="card p-4 mt-5 space-y-2 text-[17px]">
              <div className="flex justify-between"><span>سعر الطلب</span><b>{egp(subtotal)}</b></div>
              <div className="flex justify-between gap-3">
                <span className="inline-flex items-center gap-1.5"><Bike className="w-4 h-4 text-primary" />رسوم التوصيل{groups.length > 1 ? ` (${groups.length} متاجر)` : ''}</span>
                <b className={feeSum === 0 ? 'text-primary' : ''}>
                  {groups.length === 1 ? deliveryLabel(stores.find((s) => s.id === groups[0].id), zones)
                    : feeSum != null ? (feeSum === 0 ? 'مجانًا' : egp(feeSum))
                    : allRange ? `من ${egp(minSum)} لـ ${egp(maxSum)}` : 'بيتحدد بعد ما تحدد موقعك'}
                </b>
              </div>
              {feeSum == null && (
                <p className="text-stone-500 text-[16px]">الرسوم بتتحسب بعد ما تحدد موقعك في الخطوة الجاية — حسب المسافة أو المنطقة اللي المتجر محددها.</p>
              )}
              <div className="border-t border-black/5 pt-2 flex justify-between font-extrabold text-[19px] text-primary">
                <span>الإجمالي</span>
                <span>
                  {feeSum != null ? egp(subtotal + feeSum)
                    : allRange ? <span className="text-[17px]">من {egp(subtotal + minSum)} لـ {egp(subtotal + maxSum)}</span>
                    : <span className="text-[17px]">{egp(subtotal)} + التوصيل</span>}
                </span>
              </div>
              <p className="text-stone-500 text-[16px]">الدفع كاش عند الاستلام.</p>
            </div>
            <Btn className="w-full mt-5" disabled={tooMany} onClick={() => nav('/checkout')}>متابعة الطلب</Btn>
          </>
        )}
      </div>
      <Confirm open={clearOpen} title="تفضية السلة؟" text="كل المنتجات اللي في السلة هتتشال." confirmText="تفضية" danger
        onClose={() => setClearOpen(false)} onConfirm={() => { cartStore.clear(); setClearOpen(false) }} />
    </div>
  )
}
