import fs from 'fs'
import path from 'path'
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://fazmxtgjddyxjomqtkue.supabase.co'
const SERVICE_KEY = '' // ضع هنا مفتاح Secret key (sb_secret_...)

const OLD_STORAGE_BASE = 'https://api.whacka.app/storage/v1/object/public/app-images'
const NEW_STORAGE_BASE = `${SUPABASE_URL}/storage/v1/object/public/app-images`

const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

// 1. رفع جميع الصور والملفات من مجلد files/app-images
async function migrateFiles() {
  const baseDir = path.resolve('./files/app-images')
  if (!fs.existsSync(baseDir)) {
    console.log('⚠️ مجلد files/app-images غير موجود، تم تخطي رفع الملفات.')
    return
  }

  function walk(dir) {
    let results = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) results = results.concat(walk(full))
      else results.push(full)
    }
    return results
  }

  const allFiles = walk(baseDir)
  console.log(`📁 جاري رفع ${allFiles.length} ملف إلى Supabase Storage...`)

  for (const fullPath of allFiles) {
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/')
    const fileBuffer = fs.readFileSync(fullPath)
    const ext = path.extname(relPath).toLowerCase()
    const mimeMap = {
      '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
      '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.gif': 'image/gif'
    }

    const { error } = await supabase.storage.from('app-images').upload(relPath, fileBuffer, {
      contentType: mimeMap[ext] || 'application/octet-stream',
      upsert: true,
    })
    if (error) console.error(`❌ فشل رفع ${relPath}:`, error.message)
  }
  console.log('✅ اكتمل رفع جميع الملفات بنجاح!')
}

// 2. استيراد الجداول الـ 18 وتحديث روابط الصور بداخلها تلقائياً
async function migrateTables() {
  const dataDir = path.resolve('./data')
  const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.json'))

  for (const file of files) {
    const tableName = path.basename(file, '.json')
    const rawText = fs.readFileSync(path.join(dataDir, file), 'utf8')
    // استبدال روابط صور Whacka القديمة بروابط مشروع Supabase الجديد تلقائياً
    const updatedText = rawText.replaceAll(OLD_STORAGE_BASE, NEW_STORAGE_BASE)
    const rows = JSON.parse(updatedText)

    if (!Array.isArray(rows) || rows.length === 0) {
      console.log(`⏭️ جدول ${tableName}: فارغ.`)
      continue
    }

    const formatted = rows.map((r) => ({
      id: String(r.id),
      created_at: r.createdAt || new Date().toISOString(),
      updated_at: r.updatedAt || new Date().toISOString(),
      visibility: r.visibility || 'public',
      group_id: r.groupId || r.data?._groupId || null,
      data: r.data || {},
    }))

    const { error } = await supabase.from(tableName).upsert(formatted)
    if (error) console.error(`❌ خطأ في جدول ${tableName}:`, error.message)
    else console.log(`✅ جدول ${tableName}: تم استيراد ${formatted.length} سجل بنجاح.`)
  }
}

await migrateFiles()
await migrateTables()
console.log('🎉 اكتملت عملية نقل البيانات والصور بالكامل!')