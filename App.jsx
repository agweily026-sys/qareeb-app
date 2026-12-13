import React from 'react'
import { HashRouter, Routes, Route } from 'react-router-dom'
import CustomerApp from './pages/customer/CustomerApp'
import MerchantApp from './pages/merchant/MerchantApp'
import CaptainApp from './pages/captain/CaptainApp'
import AdminApp from './pages/admin/AdminApp'
import Privacy from './pages/customer/Privacy'
import Policies from './pages/customer/Policies'
import DeleteAccount from './pages/customer/DeleteAccount'
import { Toaster } from './components/ui'
import BrandSync from './components/BrandSync'

// Arabic RTL from the very first paint (platform screens read this too)
document.documentElement.lang = 'ar'
document.documentElement.dir = 'rtl'

// Installed entry links (/merchant, /captain, /admin) open their own app
;(() => {
  const p = window.location.pathname.replace(/\/+$/, '')
  for (const name of ['merchant', 'captain', 'admin']) {
    if (p.endsWith('/' + name) && !window.location.hash.startsWith('#/' + name)) {
      window.location.hash = '#/' + name
    }
  }
})()

export default function App() {
  return (
    <HashRouter>
      <div className="h-full" dir="rtl">
        <Routes>
          <Route path="/delete-account" element={<DeleteAccount />} />
          <Route path="/merchant/privacy" element={<Privacy backTo="/merchant" />} />
          <Route path="/captain/privacy" element={<Privacy backTo="/captain" />} />
          <Route path="/admin/privacy" element={<Privacy backTo="/admin" />} />
          <Route path="/merchant/policies" element={<Policies kind="merchant" backTo="/merchant" />} />
          <Route path="/merchant" element={<MerchantApp />} />
          <Route path="/merchant/*" element={<MerchantApp />} />
          <Route path="/captain" element={<CaptainApp />} />
          <Route path="/captain/*" element={<CaptainApp />} />
          <Route path="/admin" element={<AdminApp />} />
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/*" element={<CustomerApp />} />
        </Routes>
        <Toaster />
        <BrandSync />
      </div>
    </HashRouter>
  )
}
