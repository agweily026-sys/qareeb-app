import { maps } from './lib/maps'
import { MATROUH_CENTER } from './shared'

// البحث عن عنوان بالكلمات وتحويل الموقع لعنوان مقروء (بالعربي).
const BASE = 'https://nominatim.openstreetmap.org'

function shortAddress(details, fallback) {
  const d = details || {}
  const street = [d.road || d.pedestrian || d.street, d.house_number].filter(Boolean).join(' ')
  const area = d.neighbourhood || d.suburb || d.quarter || d.city_district || d.hamlet
  const city = d.city || d.town || d.village || d.state
  const parts = [street, area, city].filter(Boolean)
  const uniq = parts.filter((p, i) => parts.indexOf(p) === i)
  return uniq.length ? uniq.join('، ') : (fallback || '')
}

export async function addressFromPoint(lat, lng) {
  try {
    const r = await fetch(`${BASE}/reverse?format=json&accept-language=ar&lat=${lat}&lon=${lng}`)
    if (!r.ok) throw new Error('reverse')
    const j = await r.json()
    return shortAddress(j.address, j.display_name)
  } catch {
    try {
      const r = await maps.reverseGeocode(lat, lng)
      return shortAddress(r.details, r.address)
    } catch { return '' }
  }
}

export async function searchAddress(q) {
  const term = String(q || '').trim()
  if (term.length < 3) return []
  const [lat, lng] = MATROUH_CENTER
  const box = `${lng - 0.6},${lat + 0.4},${lng + 0.6},${lat - 0.4}`
  try {
    const r = await fetch(`${BASE}/search?format=json&addressdetails=1&accept-language=ar&countrycodes=eg&limit=6&viewbox=${box}&q=${encodeURIComponent(term)}`)
    if (!r.ok) throw new Error('search')
    const list = await r.json()
    return (list || []).map((x) => ({
      lat: parseFloat(x.lat), lng: parseFloat(x.lon),
      label: shortAddress(x.address, x.display_name),
      full: x.display_name || '',
    })).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng))
  } catch {
    try {
      const one = await maps.geocode(term)
      return one ? [{ lat: one.lat, lng: one.lng, label: one.displayName, full: one.displayName }] : []
    } catch { return [] }
  }
}
