import { db } from './lib/db'
import { storage } from './lib/storage'
import { shrinkImage } from './components/ui'

// تحسين الصور القديمة اللي في التطبيق: بتنزّل الصورة، بتصغّرها وبتضغطها،
// وبترفع النسخة الأخف وبتحدّث الصف بيها. بتشتغل بس لما الإدارة تدوس زرار.
const TARGETS = [
  { collection: 'products', field: 'image', max: 640, quality: 0.72, label: 'صور المنتجات' },
  { collection: 'stores', field: 'logo', max: 420, quality: 0.75, label: 'لوجوهات المتاجر' },
  { collection: 'banners', field: 'image', max: 960, quality: 0.74, label: 'صور البانرات' },
  { collection: 'categories', field: 'image', max: 320, quality: 0.8, label: 'صور الأقسام' },
]

export const fmtKb = (bytes) => {
  const n = Number(bytes) || 0
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} كيلو` : `${(n / (1024 * 1024)).toFixed(1)} ميجا`
}

/**
 * بتمر على كل صورة محفوظة في التطبيق.
 * onProgress({ label, saw, done, skipped, failed })
 */
export async function optimizeOldImages(onProgress) {
  const out = { saw: 0, done: 0, skipped: 0, failed: 0, before: 0, after: 0, label: '' }
  for (const t of TARGETS) {
    let rows = []
    try {
      rows = await db.selectAllShared(t.collection)
    } catch {
      continue
    }
    for (const r of rows) {
      const url = r?.[t.field]
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) continue
      out.saw++
      out.label = t.label
      onProgress?.({ ...out })
      try {
        const res = await fetch(url, { mode: 'cors', cache: 'no-store' })
        if (!res.ok) throw new Error('fetch')
        const blob = await res.blob()
        if (!String(blob.type || '').startsWith('image/')) {
          out.skipped++
          continue
        }
        const file = new File([blob], 'image', { type: blob.type })
        const small = await shrinkImage(file, t.max, t.quality)
        // مفيش فايدة من نسخة أخف بـ 8% بس — بنسيب الأصلية
        if (!small || small.size >= blob.size * 0.92) {
          out.skipped++
          continue
        }
        const { url: newUrl } = await storage.upload(small, `opt-${t.collection}-${r.id}.jpg`)
        await db.updateShared(t.collection, r.id, { [t.field]: newUrl })
        out.done++
        out.before += blob.size
        out.after += small.size
      } catch {
        out.failed++
      }
      onProgress?.({ ...out })
    }
  }
  return out
}
