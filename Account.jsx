import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { User, MapPin, LogOut, ChevronDown, ChevronLeft, Check, UserPlus, LogIn, ShieldCheck, UserX } from 'lucide-react'
import { team } from '../../lib/team'
import { useLiveShared } from '../../lib/useLive'
import { Btn, Sheet, PageLoader } from '../../components/ui'
import { PAGE, useMe, useGovernorate, USER_ROLES, brandName, useDeleteAccountLink } from '../../shared'
import { useMyRating, RatingBadge } from '../../components/Notifications'
import { openCustomerLogin } from '../../components/CustomerLogin'

function MyRating({ uid }) {
  const r = useMyRating(uid)
  return <div className="mt-1"><RatingBadge avg={r.avg} count={r.count} /></div>
}

export default function Account() {
  const me = useMe()
  const navigate = useNavigate()
  const { data: govs } = useLiveShared('governorates', { order: 'sort' })
  const [gov, chooseGov] = useGovernorate(govs)
  const [open, setOpen] = useState(false)
  const showDelete = useDeleteAccountLink()
  const roleLabel = USER_ROLES.find((r) => r.name === me.member?.role)?.label

  const openSignIn = () => openCustomerLogin()

  return (
    <div className={PAGE}>
      <div className="max-w-2xl mx-auto px-4 md:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] md:pt-8 space-y-4">
        <h1 className="font-display font-extrabold text-[28px] text-primary">حسابي</h1>
        {me.loading ? <PageLoader /> : me.user ? (
          <div className="card p-5 flex items-center gap-4">
            <span className="w-16 h-16 rounded-full bg-primary text-white flex items-center justify-center font-display font-extrabold text-2xl shrink-0">
              {(me.member?.displayName || me.user.displayName || '؟').slice(0, 1)}
            </span>
            <div className="min-w-0">
              <p className="font-bold text-[19px] truncate">{me.member?.displayName || me.user.displayName}</p>
              {me.member?.handle && <p className="text-stone-500" dir="ltr">{me.member.handle}</p>}
              {roleLabel && <p className="text-primary text-[16px] font-bold">{roleLabel}</p>}
              <MyRating uid={me.user.id} />
            </div>
          </div>
        ) : (
          <div className="gloss rounded-[26px] p-5">
            <div className="text-center">
              <User className="w-11 h-11 text-primary mx-auto" />
              <p className="font-bold text-[19px] mt-2">إنت بتتصفح كزائر</p>
              <p className="text-stone-500 mt-1">سجّل حساب جديد أو ادخل بحسابك عشان تطلب.</p>
            </div>
            <div className="mt-4 space-y-2">
              <Btn className="w-full" onClick={() => navigate('/signup')}>
                <UserPlus className="w-5 h-5" />تسجيل حساب جديد
              </Btn>
              <Btn variant="soft" className="w-full" onClick={openSignIn}>
                <LogIn className="w-5 h-5" />تسجيل الدخول
              </Btn>
            </div>
          </div>
        )}

        <button onClick={() => setOpen(true)} className="card w-full p-4 flex items-center gap-3 text-right">
          <MapPin className="w-6 h-6 text-primary" />
          <span className="flex-1"><span className="block text-stone-500 text-[16px]">المحافظة</span><span className="font-bold">{gov?.name_ar || '—'}</span></span>
          <ChevronDown className="w-5 h-5 text-stone-400" />
        </button>

        <button onClick={() => navigate('/privacy')} className="card w-full p-4 flex items-center gap-3 text-right">
          <ShieldCheck className="w-6 h-6 text-primary" />
          <span className="flex-1"><span className="block text-stone-500 text-[16px]">قانوني</span><span className="font-bold">سياسة الخصوصية</span></span>
          <ChevronLeft className="w-5 h-5 text-stone-400" />
        </button>

        {showDelete && (
          <button onClick={() => navigate('/delete-account')} className="card w-full p-4 flex items-center gap-3 text-right">
            <UserX className="w-6 h-6 text-red-700" />
            <span className="flex-1"><span className="block text-stone-500 text-[16px]">الحساب</span><span className="font-bold text-red-700">حذف الحساب</span></span>
            <ChevronLeft className="w-5 h-5 text-stone-400" />
          </button>
        )}

        {me.user && (
          <Btn variant="danger" className="w-full" onClick={() => team.logout()}><LogOut className="w-5 h-5" />تسجيل الخروج</Btn>
        )}
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title="اختار المحافظة">
        <div className="space-y-2">
          {govs.map((g) => {
            const on = gov?.id === g.id
            return (
              <button key={g.id} disabled={!g.is_active} onClick={() => { chooseGov(g.id); setOpen(false) }}
                className={`w-full min-h-[56px] rounded-2xl px-4 flex items-center justify-between ${on ? 'bg-primary text-white' : g.is_active ? 'bg-secondary' : 'bg-white border border-black/5 text-stone-400'}`}>
                <span className="font-bold text-[17px]">{g.name_ar}</span>
                {on ? <Check className="w-5 h-5" /> : !g.is_active && <span className="text-[13px] font-bold bg-stone-100 rounded-full px-2.5 py-1">قريبًا</span>}
              </button>
            )
          })}
        </div>
      </Sheet>
    </div>
  )
}
