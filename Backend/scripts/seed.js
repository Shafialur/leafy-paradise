/**
 * npm run seed
 *   Upserts the Leafy Paradise catalogue: 5 categories, 12 subcategories and
 *   30 plants. Safe to re-run: rows are matched on their unique slug
 *   (INSERT ... ON DUPLICATE KEY UPDATE), so nothing is ever duplicated.
 *
 * npm run seed -- --refresh-images
 *   Also re-fetches Unsplash photos for plants that already have one.
 *
 * What a re-run changes:
 *   - Refreshed from this file: names, botanical names, descriptions, care,
 *     category, MRP, selling price, featured flag.
 *   - Left as the admin set them: stock_qty, is_active, and image_url (a plant
 *     keeps its photo unless it only has a fallback, or --refresh-images is used).
 *
 * Photos: each plant is searched on Unsplash with UNSPLASH_ACCESS_KEY. Demo
 * Unsplash keys allow 50 requests per hour, so plants that already have a real
 * photo are skipped. If the key is missing, a search returns nothing, or the
 * limit is hit, the plant gets its category's fallback photo instead (fixed
 * Unsplash URLs that were checked to load).
 */
const env = require('../config/env');
const { pool, query, withTransaction } = require('../config/db');
const { discountPercent } = require('../utils/format');

const UNSPLASH_KEY = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
const REFRESH_IMAGES = process.argv.includes('--refresh-images');
const REQUEST_DELAY_MS = 300;

// Fallback photos, one per top-level category plus a generic one.
const FALLBACK_IMAGES = {
  // Purple flowers in a clay pot (Jason Leung)
  'flower-plants': 'https://images.unsplash.com/photo-1585533337541-1549f1274711?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTc3MDg0fDB8MXxzZWFyY2h8M3x8Zmxvd2VyaW5nJTIwcGxhbnQlMjBwb3R8ZW58MHwxfHx8MTc5ODM3MDE2NHww&ixlib=rb-4.1.0&q=80&w=1080',
  // Monstera in a terracotta pot (Febri Adiawarja)
  'indoor-plants': 'https://images.unsplash.com/photo-1762755647813-017e128a4ba0?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTc3MDg0fDB8MXxzZWFyY2h8MXx8aW5kb29yJTIwcGxhbnQlMjBwb3R8ZW58MHwxfHx8MTc5ODM3MDE2NXww&ixlib=rb-4.1.0&q=80&w=1080',
  // Palm fronds (Victoria Alexander)
  'outdoor-plants': 'https://images.unsplash.com/photo-1635966199536-943870e90b84?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTc3MDg0fDB8MXxzZWFyY2h8M3x8Z2FyZGVuJTIwcGFsbSUyMG91dGRvb3J8ZW58MHwxfHx8MTc5ODM3MDE2Nnww&ixlib=rb-4.1.0&q=80&w=1080',
  // Lemons with potted citrus trees (ruha zaitoun)
  'fruit-plants': 'https://images.unsplash.com/photo-1758443293339-b64738932e11?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTc3MDg0fDB8MXxzZWFyY2h8MXx8bGVtb24lMjB0cmVlJTIwcG90fGVufDB8MXx8fDE3OTgzNzAxODJ8MA&ixlib=rb-4.1.0&q=80&w=1080',
  // Succulents in clay pots (Annie Spratt)
  'succulents-medicinal': 'https://images.unsplash.com/photo-1459156212016-c812468e2115?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTc3MDg0fDB8MXxzZWFyY2h8Mnx8c3VjY3VsZW50JTIwcG90fGVufDB8MXx8fDE3OTgzNzAxNjh8MA&ixlib=rb-4.1.0&q=80&w=1080',
  // A plant in a pot (Denley Photography)
  default: 'https://images.unsplash.com/photo-1669392597221-bbfd4b6e13ff?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTc3MDg0fDB8MXxzZWFyY2h8Mnx8aW5kb29yJTIwcGxhbnQlMjBwb3R8ZW58MHwxfHx8MTc5ODM3MDE2NXww&ixlib=rb-4.1.0&q=80&w=1080',
};
const FALLBACK_SET = new Set(Object.values(FALLBACK_IMAGES));

const CATEGORIES = [
  {
    name: 'Flower Plants',
    slug: 'flower-plants',
    description: 'Flowering plants for balconies, gardens and the puja corner, from seasonal genda to year-round gudhal.',
    subcategories: [
      { name: 'Seasonal Blooms', slug: 'seasonal-blooms', description: 'Short-season flowers for winter beds, pots and festival colour.' },
      { name: 'Perennial Shrubs', slug: 'perennial-shrubs', description: 'Flowering shrubs that come back and bloom year after year.' },
      { name: 'Fragrant & Climbers', slug: 'fragrant-climbers', description: 'Scented flowers and climbers for railings, trellises and entrances.' },
    ],
  },
  {
    name: 'Indoor Plants',
    slug: 'indoor-plants',
    description: 'Foliage plants that do well inside Indian homes and offices, away from harsh sun.',
    subcategories: [
      { name: 'Air Purifying', slug: 'air-purifying', description: 'Hardy leafy plants for living rooms and bedrooms.' },
      { name: 'Low Light Foliage', slug: 'low-light-foliage', description: 'Plants that cope with dim corners, corridors and north-facing rooms.' },
      { name: 'Tabletop Decor', slug: 'tabletop-decor', description: 'Compact plants for desks, shelves and side tables.' },
    ],
  },
  {
    name: 'Outdoor Plants',
    slug: 'outdoor-plants',
    description: 'Palms, hedges and colourful foliage for gardens, terraces and verandas.',
    subcategories: [
      { name: 'Garden Palms & Hedges', slug: 'garden-palms-hedges', description: 'Palms and screening plants for privacy and shade.' },
      { name: 'Sun-Loving Ornamentals', slug: 'sun-loving-ornamentals', description: 'Bright foliage and bonsai that colour up in strong light.' },
    ],
  },
  {
    name: 'Fruit Plants',
    slug: 'fruit-plants',
    description: 'Fruit saplings for the garden or a large terrace pot.',
    subcategories: [
      { name: 'Grafted Tropical Fruits', slug: 'grafted-tropical-fruits', description: 'Grafted saplings that fruit years sooner than seed-grown trees.' },
      { name: 'Patio & Pot Fruits', slug: 'patio-pot-fruits', description: 'Fruit plants that stay compact and bear well in containers.' },
    ],
  },
  {
    name: 'Succulents & Medicinal',
    slug: 'succulents-medicinal',
    description: 'Low-water succulents and the sacred and herbal plants of an Indian home.',
    subcategories: [
      { name: 'Succulents & Cacti', slug: 'succulents-cacti', description: 'Water-storing plants that thrive on sun and neglect.' },
      { name: 'Sacred & Herbal', slug: 'sacred-herbal', description: 'Plants for puja, kadha and the kitchen garden.' },
    ],
  },
];

// [name, botanical_name, slug, subcategory slug, MRP, selling, sunlight, water, difficulty, stock, featured, unsplash query, description]
const PLANTS = [
  // ---- Flower Plants ----
  ['Desi Hibiscus (Gudhal)', 'Hibiscus rosa-sinensis', 'desi-hibiscus-gudhal', 'perennial-shrubs', 449, 349,
    'Full sun, 5–6 hours', 'Daily in summer, every 2 days in winter', 'Easy', 40, false, 'red hibiscus flower',
    'The single red gudhal grown in Indian courtyards for daily puja. Flowers almost all year in full sun and bounces back quickly from a hard prune.'],
  ['Bougainvillea Pink Pixie', "Bougainvillea glabra 'Pink Pixie'", 'bougainvillea-pink-pixie', 'fragrant-climbers', 599, 449,
    'Full sun, 6+ hours', 'Let the soil dry between waterings', 'Easy', 25, true, 'pink bougainvillea',
    'A compact, slow-growing bougainvillea with short stems packed with pink bracts. Suits a balcony pot better than the sprawling kinds, and blooms hardest when kept on the dry side.'],
  ['Kashmiri Rose', 'Rosa damascena', 'kashmiri-rose', 'perennial-shrubs', 499, 379,
    'Full sun, 6 hours', 'When the top inch of soil is dry', 'Moderate', 30, false, 'pink damask rose',
    'The fragrant damask rose used for gulkand and rose water, with many-petalled pink flowers. Deadhead spent blooms and feed monthly for repeat flowering.'],
  ['Mogra (Arabian Jasmine)', 'Jasminum sambac', 'mogra-arabian-jasmine', 'fragrant-climbers', 399, 299,
    'Full sun, 4–6 hours', 'Keep soil moist through summer', 'Easy', 45, true, 'jasmine sambac flowers',
    'White, double-petalled mogra that scents a whole balcony on summer evenings. Flowers heavily from March to July; pinch the tips after each flush to keep it bushy.'],
  ['Ixora Rugmini', "Ixora coccinea 'Rugmini'", 'ixora-rugmini', 'perennial-shrubs', 449, 349,
    'Full sun to partial shade', 'Every 2 days; keep soil slightly moist', 'Easy', 28, false, 'ixora flowers',
    'A dwarf ixora that carries dense, rounded flower clusters for most of the year. Stays compact for borders and pots, and prefers slightly acidic soil.'],
  ['Adenium Desert Rose', 'Adenium obesum', 'adenium-desert-rose', 'perennial-shrubs', 799, 599,
    'Full sun, 6+ hours', 'Only when the soil is completely dry', 'Moderate', 18, false, 'adenium desert rose',
    'A succulent shrub with a swollen base and trumpet-shaped flowers. Loves heat and neglect; overwatering is the one thing that kills it.'],
  ['Peace Lily', 'Spathiphyllum wallisii', 'peace-lily', 'perennial-shrubs', 549, 429,
    'Bright indirect light', 'When the topsoil feels dry; leaves droop when thirsty', 'Easy', 35, false, 'peace lily plant',
    'Glossy dark leaves and white spathes that appear several times a year indoors. One of the few flowering plants that does well away from a window.'],
  ['Marigold French', 'Tagetes patula', 'marigold-french', 'seasonal-blooms', 199, 149,
    'Full sun', 'Every 2 days; avoid wetting the flowers', 'Easy', 60, false, 'french marigold flowers',
    'Bushy, compact genda in orange and yellow for winter beds, pots and festival decoration. A classic companion plant in kitchen gardens.'],
  ['Aparajita (Blue Pea)', 'Clitoria ternatea', 'aparajita-blue-pea', 'fragrant-climbers', 299, 229,
    'Full sun to partial shade', 'When the topsoil is dry', 'Easy', 40, false, 'butterfly pea flower',
    'A fast twining climber with deep blue flowers offered in puja and brewed into blue tea. Give it a trellis or railing and it will cover it within a season.'],
  ['Plumeria (Champa)', 'Plumeria rubra', 'plumeria-champa', 'fragrant-climbers', 899, 699,
    'Full sun, 6+ hours', 'Weekly; keep dry in winter', 'Moderate', 15, false, 'plumeria flowers',
    'The temple tree, with waxy, sweet-scented flowers at the branch tips. Drops its leaves in winter and flowers again from spring through the monsoon.'],

  // ---- Indoor Plants ----
  ['Golden Money Plant (Pothos)', 'Epipremnum aureum', 'golden-money-plant-pothos', 'low-light-foliage', 299, 229,
    'Low to bright indirect light', 'When the top 2 inches of soil are dry', 'Easy', 60, true, 'golden pothos',
    'Gold-splashed, heart-shaped leaves on trailing vines. Grows in soil or a bottle of water and tolerates the dim corners most plants will not.'],
  ['Snake Plant (Sansevieria Laurentii)', "Dracaena trifasciata 'Laurentii'", 'snake-plant-sansevieria-laurentii', 'air-purifying', 499, 379,
    'Low to bright indirect light', 'Every 2–3 weeks; less in winter', 'Easy', 50, true, 'snake plant',
    'Upright, banded leaves with yellow edges. Close to indestructible: it handles low light, dry air and missed waterings.'],
  ['ZZ Plant', 'Zamioculcas zamiifolia', 'zz-plant', 'low-light-foliage', 699, 529,
    'Low to medium indirect light', 'Every 2–3 weeks', 'Easy', 30, false, 'zz plant',
    'Waxy, deep green leaflets on arching stems. Stores water in underground rhizomes, which makes it ideal for offices and for people who travel.'],
  ['Areca Palm', 'Dypsis lutescens', 'areca-palm', 'air-purifying', 799, 599,
    'Bright indirect light', 'Keep soil lightly moist, never waterlogged', 'Moderate', 25, true, 'areca palm',
    'Feathery, arching fronds on clustered cane stems. A favourite living-room palm that likes humidity and a spot near a bright window.'],
  ['Monstera Deliciosa', 'Monstera deliciosa', 'monstera-deliciosa', 'air-purifying', 1299, 949,
    'Bright indirect light', 'When the top 2 inches of soil are dry', 'Moderate', 20, true, 'monstera deliciosa',
    'Large split leaves that develop more holes as the plant matures. Give it a moss pole to climb and room to spread.'],
  ['Aglaonema Pink Valentine', "Aglaonema 'Pink Valentine'", 'aglaonema-pink-valentine', 'low-light-foliage', 649, 499,
    'Low to medium indirect light', 'When the topsoil is dry', 'Easy', 30, false, 'pink aglaonema',
    'Pink leaves edged in green that hold their colour even in low light. Slow growing and compact, good for desks and shelves.'],
  ['Spider Plant', 'Chlorophytum comosum', 'spider-plant', 'tabletop-decor', 249, 189,
    'Bright indirect light', 'Keep soil evenly moist', 'Easy', 45, false, 'spider plant',
    'Arching striped leaves and baby plantlets that hang from long runners. Easy to propagate and safe around pets.'],
  ['Syngonium Pink Neon', "Syngonium podophyllum 'Neon Robusta'", 'syngonium-pink-neon', 'tabletop-decor', 349, 269,
    'Bright indirect light', 'When the top inch of soil is dry', 'Easy', 35, false, 'pink syngonium',
    'Arrow-shaped leaves in soft neon pink. Bright, indirect light keeps the colour strong; trim long stems to keep it bushy.'],

  // ---- Outdoor Plants ----
  ['Croton Petra', "Codiaeum variegatum 'Petra'", 'croton-petra', 'sun-loving-ornamentals', 399, 299,
    'Full sun to bright light', 'When the topsoil is dry', 'Moderate', 30, false, 'croton plant leaves',
    'Thick, leathery leaves veined in red, orange, yellow and green. The more sun it gets, the brighter the colours.'],
  ['Ficus Bonsai', 'Ficus microcarpa', 'ficus-bonsai', 'sun-loving-ornamentals', 1499, 1099,
    'Bright light with morning sun', 'When the topsoil is dry; mist in dry weather', 'Moderate', 12, false, 'ficus bonsai',
    'A trained ficus bonsai with a thickened trunk and aerial roots. Forgiving for beginners; pinch new shoots to keep its shape.'],
  ['Bamboo Palm', 'Chamaedorea seifrizii', 'bamboo-palm', 'garden-palms-hedges', 899, 699,
    'Partial shade to bright indirect light', 'Keep soil moist, not soggy', 'Easy', 20, false, 'bamboo palm plant',
    'Clustered slender canes with fine, bamboo-like fronds. Works as a living screen on shaded patios and verandas.'],
  ['Coleus Velvet Mix', 'Plectranthus scutellarioides', 'coleus-velvet-mix', 'sun-loving-ornamentals', 249, 189,
    'Partial sun', 'Every 1–2 days in summer', 'Easy', 50, false, 'coleus leaves',
    'Velvety leaves in mixed shades of maroon, lime and pink. Pinch off the flower spikes to keep the foliage full.'],

  // ---- Fruit Plants ----
  ['Alphonso Mango (Grafted)', "Mangifera indica 'Alphonso'", 'alphonso-mango-grafted', 'grafted-tropical-fruits', 999, 749,
    'Full sun, 6+ hours', 'Twice a week; less once established', 'Moderate', 20, true, 'mango tree',
    'A grafted Hapus sapling, the king of Indian mangoes. Grafted plants start fruiting in 3–4 years; plant in the ground or a large drum with good drainage.'],
  ['Kagzi Nimbu (Thai Lemon)', 'Citrus aurantiifolia', 'kagzi-nimbu-thai-lemon', 'patio-pot-fruits', 449, 349,
    'Full sun, 6 hours', 'When the topsoil is dry', 'Easy', 35, false, 'lemon tree',
    'Thin-skinned, juicy kagzi lemons on a compact plant that fruits well in pots. Bears through most of the year with monthly feeding.'],
  ['Guava Allahabad Safeda', "Psidium guajava 'Allahabad Safeda'", 'guava-allahabad-safeda', 'grafted-tropical-fruits', 549, 429,
    'Full sun', 'Twice a week', 'Easy', 25, false, 'guava tree',
    'The classic round guava with sweet white flesh and few seeds. Hardy and quick to bear, often within its second year.'],
  ['Pomegranate Bhagwa', "Punica granatum 'Bhagwa'", 'pomegranate-bhagwa', 'patio-pot-fruits', 599, 449,
    'Full sun, 6+ hours', 'When the topsoil is dry', 'Easy', 22, false, 'pomegranate tree',
    'The saffron-skinned anar grown across Maharashtra, with deep red, soft-seeded arils. Handles heat and dry spells and fruits well in a large pot.'],
  ['Dragon Fruit Red', 'Selenicereus costaricensis', 'dragon-fruit-red', 'patio-pot-fruits', 499, 379,
    'Full sun', 'Weekly; let the soil dry between waterings', 'Easy', 25, false, 'dragon fruit plant',
    'A climbing cactus that bears red-fleshed dragon fruit. Train it up a post; its flowers open at night during the monsoon.'],

  // ---- Succulents & Medicinal ----
  ['Jade Plant (Crassula)', 'Crassula ovata', 'jade-plant-crassula', 'succulents-cacti', 349, 269,
    'Bright light with some direct sun', 'Only when the soil is fully dry', 'Easy', 40, false, 'jade plant',
    'Thick, glossy, coin-shaped leaves on woody stems, a popular good-luck plant for entrances and desks. Grows slowly into a tree-like shape.'],
  ['Aloe Vera Medicinal', 'Aloe barbadensis miller', 'aloe-vera-medicinal', 'succulents-cacti', 249, 189,
    'Bright light to full sun', 'Every 2–3 weeks', 'Easy', 50, false, 'aloe vera plant',
    'Ghritkumari with thick, gel-filled leaves for skin and hair care. Produces pups at the base that can be split into new pots.'],
  ['Rama Tulsi (Holy Basil)', 'Ocimum tenuiflorum', 'rama-tulsi-holy-basil', 'sacred-herbal', 199, 149,
    'Full sun, 4–6 hours', 'Daily in summer; keep soil moist', 'Easy', 60, true, 'tulsi plant',
    'Green-leaved Rama tulsi for the household tulsi pot and daily kadha. Pinch off the flower spikes to keep it leafy.'],
].map(([name, botanical_name, slug, subcategory, retail_price, selling_price, care_sunlight, care_water,
  care_difficulty, stock_qty, is_featured, search, description]) => ({
  name, botanical_name, slug, subcategory, retail_price, selling_price, care_sunlight, care_water,
  care_difficulty, stock_qty, is_featured, search, description,
}));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Fail before touching the database if the catalogue data is inconsistent. */
function validateCatalogue() {
  const subToParent = new Map();
  for (const c of CATEGORIES) for (const s of c.subcategories) subToParent.set(s.slug, c.slug);

  const slugs = new Set();
  for (const p of PLANTS) {
    if (slugs.has(p.slug)) throw new Error(`Duplicate plant slug: ${p.slug}`);
    slugs.add(p.slug);
    if (!subToParent.has(p.subcategory)) throw new Error(`${p.name}: unknown subcategory ${p.subcategory}`);
    const off = (p.retail_price - p.selling_price) / p.retail_price;
    if (off < 0.18 || off > 0.3) {
      throw new Error(`${p.name}: discount ${(off * 100).toFixed(1)}% is outside the 18–30% range`);
    }
  }
  if (PLANTS.length !== 30) throw new Error(`Expected 30 plants, found ${PLANTS.length}`);
  return subToParent;
}

/** Unsplash search state shared across calls, so we stop asking once the key fails or runs out. */
const unsplash = { enabled: Boolean(UNSPLASH_KEY), requests: 0, remaining: null, stopReason: null };

async function searchUnsplash(term) {
  if (!unsplash.enabled) return null;
  if (unsplash.requests > 0) await sleep(REQUEST_DELAY_MS);
  unsplash.requests += 1;

  const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(term)}&per_page=1&orientation=portrait`;
  let res;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Client-ID ${UNSPLASH_KEY}`, 'Accept-Version': 'v1' },
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    console.warn(`  Unsplash request failed for "${term}": ${err.message}`);
    return null;
  }

  const remaining = res.headers.get('x-ratelimit-remaining');
  if (remaining !== null) unsplash.remaining = Number(remaining);

  if (res.status === 401 || res.status === 403 || res.status === 429) {
    const body = await res.text().catch(() => '');
    unsplash.enabled = false;
    unsplash.stopReason = /rate limit/i.test(body) || res.status === 429
      ? 'Unsplash hourly rate limit reached'
      : `Unsplash rejected the access key (HTTP ${res.status})`;
    console.warn(`  ${unsplash.stopReason}; using fallback photos for the rest.`);
    return null;
  }
  if (!res.ok) {
    console.warn(`  Unsplash returned HTTP ${res.status} for "${term}"`);
    return null;
  }

  const data = await res.json();
  const photo = data.results && data.results[0];
  if (!photo || !photo.urls || !photo.urls.regular) return null;
  return { url: photo.urls.regular, credit: photo.user ? photo.user.name : 'Unknown' };
}

async function upsertCategory(conn, { name, slug, parentId, description, imageUrl, displayOrder }) {
  await conn.query(
    `INSERT INTO categories (name, slug, parent_id, description, image_url, display_order)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       name = ?, parent_id = ?, description = ?, display_order = ?,
       image_url = COALESCE(image_url, ?)`,
    [name, slug, parentId, description, imageUrl, displayOrder,
      name, parentId, description, displayOrder, imageUrl]
  );
  const [[row]] = await conn.query('SELECT id FROM categories WHERE slug = ?', [slug]);
  return row.id;
}

async function seedCategories() {
  return withTransaction(async (conn) => {
    const ids = new Map();
    for (const [i, cat] of CATEGORIES.entries()) {
      const parentId = await upsertCategory(conn, {
        name: cat.name,
        slug: cat.slug,
        parentId: null,
        description: cat.description,
        imageUrl: FALLBACK_IMAGES[cat.slug] || FALLBACK_IMAGES.default,
        displayOrder: i + 1,
      });
      ids.set(cat.slug, parentId);
      for (const [j, sub] of cat.subcategories.entries()) {
        ids.set(sub.slug, await upsertCategory(conn, {
          name: sub.name,
          slug: sub.slug,
          parentId,
          description: sub.description,
          imageUrl: null,
          displayOrder: j + 1,
        }));
      }
    }
    return ids;
  });
}

async function upsertPlant(p, categoryId, subcategoryId, imageUrl) {
  await query(
    `INSERT INTO products
       (category_id, subcategory_id, name, botanical_name, slug, description,
        care_sunlight, care_water, care_difficulty, retail_price, selling_price,
        stock_qty, is_featured, is_active, image_url, gallery_urls)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
     ON DUPLICATE KEY UPDATE
       category_id = ?, subcategory_id = ?, name = ?, botanical_name = ?, description = ?,
       care_sunlight = ?, care_water = ?, care_difficulty = ?, retail_price = ?,
       selling_price = ?, is_featured = ?, image_url = ?`,
    [
      categoryId, subcategoryId, p.name, p.botanical_name, p.slug, p.description,
      p.care_sunlight, p.care_water, p.care_difficulty, p.retail_price, p.selling_price,
      p.stock_qty, p.is_featured, imageUrl, JSON.stringify([]),
      categoryId, subcategoryId, p.name, p.botanical_name, p.description,
      p.care_sunlight, p.care_water, p.care_difficulty, p.retail_price,
      p.selling_price, p.is_featured, imageUrl,
    ]
  );
}

async function main() {
  const subToParent = validateCatalogue();
  console.log(`Seeding "${env.db.database}" on ${env.db.host}:${env.db.port}`);
  if (!UNSPLASH_KEY) console.log('UNSPLASH_ACCESS_KEY is not set: every plant gets a fallback photo.');

  const categoryIds = await seedCategories();
  const subCount = CATEGORIES.reduce((n, c) => n + c.subcategories.length, 0);
  console.log(`Categories: ${CATEGORIES.length} parents, ${subCount} subcategories upserted.\n`);

  const existing = new Map(
    (await query('SELECT slug, image_url FROM products WHERE slug IN (?)', [PLANTS.map((p) => p.slug)]))
      .map((r) => [r.slug, r.image_url])
  );

  const tally = { unsplash: 0, kept: 0, fallback: 0 };
  const credits = [];

  for (const p of PLANTS) {
    const parentSlug = subToParent.get(p.subcategory);
    const current = existing.get(p.slug);
    const hasRealPhoto = current && !FALLBACK_SET.has(current);

    let imageUrl;
    let source;
    if (hasRealPhoto && !REFRESH_IMAGES) {
      imageUrl = current;
      source = 'kept';
    } else {
      const photo = await searchUnsplash(p.search);
      if (photo) {
        imageUrl = photo.url;
        source = 'unsplash';
        credits.push(`${p.name}: photo by ${photo.credit} on Unsplash`);
      } else if (hasRealPhoto) {
        imageUrl = current; // --refresh-images found nothing better; keep the old one
        source = 'kept';
      } else {
        imageUrl = FALLBACK_IMAGES[parentSlug] || FALLBACK_IMAGES.default;
        source = 'fallback';
      }
    }
    tally[source] += 1;

    await upsertPlant(p, categoryIds.get(parentSlug), categoryIds.get(p.subcategory), imageUrl);
    const pct = discountPercent(p.retail_price, p.selling_price);
    console.log(
      `  ${existing.has(p.slug) ? 'updated' : 'added  '}  ${p.name.padEnd(36)} ₹${String(p.selling_price).padStart(4)}  (MRP ₹${p.retail_price}, ${pct}% off)  photo: ${source}`
    );
  }

  const [[counts]] = await pool.query(
    'SELECT (SELECT COUNT(*) FROM categories) AS categories, (SELECT COUNT(*) FROM products) AS products'
  );
  console.log(`\nPhotos: ${tally.unsplash} from Unsplash, ${tally.kept} kept, ${tally.fallback} fallback.`);
  if (unsplash.requests) {
    console.log(`Unsplash requests this run: ${unsplash.requests}${unsplash.remaining !== null ? ` (${unsplash.remaining} left this hour)` : ''}.`);
  }
  if (unsplash.stopReason) console.log(`${unsplash.stopReason}. Re-run later to replace the fallbacks.`);
  if (credits.length) {
    console.log('\nPhoto credits (Unsplash asks apps to credit photographers where photos are shown):');
    for (const line of credits) console.log(`  ${line}`);
  }
  console.log(`\nDone. Database now holds ${counts.categories} categories and ${counts.products} products.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
