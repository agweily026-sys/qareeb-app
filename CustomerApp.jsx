import React, { useEffect } from 'react'
import { Routes, Route, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Home as HomeIcon, ShoppingBag, ReceiptText, User, Bell } from 'lucide-react'
import { useNotificationHub, useMyNotes, BellButton } from '../../components/Notifications'
import Home from './Home'
import StorePage from './StorePage'
import Cart from './Cart'
import Checkout from './Checkout'
import Orders from './Orders'
import OrderDetail from './OrderDetail'
import Account from './Account'
import Signup from './Signup'
import BookAppointment from './BookAppointment'
import Privacy from './Privacy'
import Policies from './Policies'
import CategoryPage from './CategoryPage'
import { CustomerLoginHost } from '../../components/CustomerLogin'
import { useCart, cartCount, useBrand, useMe } from '../../shared'
import { BrandLogo } from '../../components/ui'

const TABS = [
  { to: '/', label: 'الرئيسية', icon: HomeIcon, end: true },
  { to: '/cart', label: 'السلة', icon: ShoppingBag, badge: true },
  { to: '/orders', label: 'طلباتي', icon: ReceiptText },
  { to: '/account', label: 'حسابي', icon: User },
]

function TabLink({ t, count, desktop }) {
  const Icon = t.icon
  return (
    <NavLink to={t.to} end={t.end}
      className={({ isActive }) => desktop
        ? `flex items-center gap-2 px-4 min-h-[44px] rounded-xl font-bold transition ${isActive ? 'bg-primary text-white' : 'text-primary hover:bg-secondary'}`
        : `flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[60px] text-[16px] font-bold transition ${isActive ? 'text-primary' : 'text-stone-400'}`}>
      <span className="relative">
        <Icon className={desktop ? 'w-5 h-5' : 'w-6 h-6'} />
        {t.badge && count > 0 && (
          <span className="absolute -top-2 -left-2.5 min-w-[20px] h-5 px-1 rounded-full bg-primary text-white text-[11px] flex items-center justify-center ring-2 ring-white">{count}</span>
        )}
      </span>
      {t.label}
    </NavLink>
  )
}

export default function CustomerApp() {
  const { pathname } = useLocation()
  const cart = useCart()
  const count = cartCount(cart)
  const brand = useBrand()
  const hideNav = pathname.startsWith('/checkout') || pathname.startsWith('/signup')
  const me = useMe()
  const navigate = useNavigate()
  const uid = me.user?.id || ''
  const myRole = me.member?.role

  // حساب التاجر أو الكابتن ميفضلش في نسخة العميل — يتحوّل لتطبيقه
  useEffect(() => {
    if (myRole === 'merchant') navigate('/merchant', { replace: true })
    else if (myRole === 'captain') navigate('/captain', { replace: true })
  }, [myRole])
  const notes = useMyNotes({ to_user: uid }, !!uid)
  const hub = useNotificationHub({
    items: notes.items, ready: notes.ready && !!uid, seenKey: 'customer:' + uid,
    onOpenItem: (i) => i.order_id && navigate(`/orders/${i.order_id}`),
    soundControl: false, forceSound: true,
  })

  return (
    <div className="h-full flex flex-col">
      <header className="hidden md:block border-b border-black/5 bg-white shrink-0">
        <div className="max-w-6xl mx-auto px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo className="w-11 h-11" />
            <span className="font-display font-extrabold text-3xl text-primary">{brand.name}</span>
            {brand.tagline && <span className="text-stone-500 text-[16px]">{brand.tagline}</span>}
          </div>
          <nav className="flex items-center gap-1">
            {TABS.map((t) => <TabLink key={t.to} t={t} count={count} desktop />)}
            {uid && <BellButton unread={hub.unread} onClick={hub.openSheet} className="mr-1" />}
          </nav>
        </div>
      </header>
      <div className="flex-1 min-h-0">
        <Routes>
          <Route index element={<Home />} />
          <Route path="store/:id" element={<StorePage />} />
          <Route path="category/:id" element={<CategoryPage />} />
          <Route path="policies" element={<Policies kind="customer" />} />
          <Route path="policies/customer" element={<Policies kind="customer" />} />
          <Route path="policies/merchant" element={<Policies kind="merchant" />} />
          <Route path="book/:catId" element={<BookAppointment />} />
          <Route path="book/:catId/:storeId" element={<BookAppointment />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="account" element={<Account />} />
          <Route path="signup" element={<Signup />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      {!hideNav && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-black/5 pb-[env(safe-area-inset-bottom,0px)]">
          <div className="flex">
            {TABS.map((t) => <TabLink key={t.to} t={t} count={count} />)}
            {uid && (
              <button onClick={hub.openSheet} className="flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[60px] text-[16px] font-bold text-stone-400">
                <span className="relative">
                  <Bell className="w-6 h-6" />
                  {hub.unread > 0 && <span className="absolute -top-2 -left-2.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] flex items-center justify-center ring-2 ring-white">{hub.unread}</span>}
                </span>
                إشعارات
              </button>
            )}
          </div>
        </nav>
      )}
      {hub.ui}
      <CustomerLoginHost />
    </div>
  )
}
