// صور الأقسام — صور حقيقية مصغّرة (عرض ٤٠٠ بكسل) محفوظة في مساحة التطبيق،
// فبتحمّل بسرعة على الموبايل. كل قسم عنده سلسلة صور: الصورة المحفوظة في
// البيانات، وبعدها الصورة المعتمدة عندنا، وبعدها نفس الصورة من مصدر خارجي.
// لو كلهم فشلوا بنعرض خانة ملوّنة برمز القسم — عمرها ما تفضل بيضاء فاضية.
const BASE = 'https://api.whacka.app/storage/v1/object/public/app-images/e3d1ef6a-3f99-49c8-9655-124c89312b83/'
const U = (id) => `https://images.unsplash.com/photo-${id}?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixlib=rb-4.1.0&q=70&w=400`

// صور محفوظة عندنا (سريعة) — لكل قسم صورة حقيقية معتمدة
export const CATEGORY_ART = {
  pharmacy: BASE + '11ea865c-369e-44ed-b0de-c113961ffd29.jpg',
  clinics: BASE + 'da417a94-2acc-43df-b14a-9df70d836c56.jpg',
  restaurants: BASE + '11543d22-7995-4818-aed4-5d0ad4545446.jpg',
  supermarket: BASE + 'fff13328-c224-4cdb-9a95-aa608d03fa48.jpg',
  vegetables: BASE + 'fea23646-bd9d-4183-bbec-87042627886d.jpg',
  pizza: BASE + 'f1f662d9-a675-4d5a-a2b8-687652f19478.jpg',
  grills: BASE + 'b1990bd1-7eea-4c55-b336-e11cd96b05aa.jpg',
  fish: BASE + 'ad63ef4d-c89e-482c-a7b5-72e4a8559dbf.jpg',
  'fast-food': BASE + 'a4029f04-1292-405e-9ff1-face48b7de88.jpg',
  sweets: BASE + '7f2f243d-bc8b-4cd4-840b-2978fabb4996.jpg',
  services: BASE + '3c7b48ff-af57-4924-a441-66bf4647efdb.jpg',
  tourism: BASE + '40f7be0f-b3f4-4456-b45c-3c7a1c7c88c8.jpg',
}

// نفس الصور من مصدرها الأصلي — احتياطي تاني لو مساحة التطبيق مش متاحة
const CATEGORY_ART_REMOTE = {
  pharmacy: U('1781450031570-8f9c972f2d3b'),
  clinics: U('1519494026892-80bbd2d6fd0d'),
  restaurants: U('1574966739987-65e38db0f7ce'),
  supermarket: U('1601598851547-4302969d0614'),
  vegetables: U('1687199129802-3e4cc27baac0'),
  pizza: U('1571997478779-2adcbbe9ab2f'),
  grills: U('1555939594-58d7cb561ad1'),
  fish: U('1611214774777-3d997a9d0e35'),
  'fast-food': U('1568901346375-23c9450c58cd'),
  sweets: U('1598110750624-207050c4f28c'),
  services: U('1581783898377-1c85bf937427'),
  tourism: U('1775152928511-a18ed5197827'),
}

export const CATEGORY_CREDITS =
  'صور الأقسام من Unsplash — Barney Goodman · Martha Dominguez de Gouveia · Ronan · Eduardo Soares · Bovia & Co. Photography · shayan ramesht · Victoria Shes · Tapan Kumar Choudhury · amirali mirhashemian · Syed F Hashemi · Julie Molliver · Jonathan Ikemura'

const clean = (v) => (typeof v === 'string' ? v.trim() : '')
const slugOf = (cat) => clean(cat?.slug)

// الصورة الأولى: اللي متسجلة للقسم في الإدارة، وإلا الصورة المعتمدة
export function categoryPhoto(cat) {
  return clean(cat?.image) || CATEGORY_ART[slugOf(cat)] || ''
}

// الصور البديلة بالترتيب: المعتمدة عندنا، وبعدها نفسها من المصدر الخارجي
export function categoryPhotoFallbacks(cat) {
  const slug = slugOf(cat)
  return [CATEGORY_ART[slug], CATEGORY_ART_REMOTE[slug]].filter(Boolean)
}

// للاستخدام لو محتاج بديل واحد بس
export function categoryPhotoFallback(cat) {
  return categoryPhotoFallbacks(cat)[0] || ''
}
