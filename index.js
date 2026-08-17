/**
 * Paimon.moe Scraper, CLI & REST API (Production-Grade, Full-Dataset & Future-Proof)
 * Creator: Lann
 * 
 * Fitur:
 * - Resilient Scraper Engine:
 *   * Dynamic multi-page chunk discovery (kebal perubahan hash chunk)
 *   * Full-schema extractor: Characters (+Ascension & Stats), Weapons (+Skill, Substat & Ascension),
 *     Artifacts (+5 Piece details & Icons), Items (513 items), Farming Schedule, Domains, Furnishings
 *   * Graceful offline fallback ke cache lokal jika server target down
 * - Interactive CLI:
 *   * Compact preview mode & Full JSON dump mode
 * - REST API Web Server:
 *   * Advanced filtering (element, weapon, rarity, day, category, fuzzy search)
 *   * Flexible ID lookup (case-insensitive, space/underscore/hyphen agnostic)
 *   * Endpoints: /api, /api/all, /api/timeline, /api/characters, /api/weapons,
 *     /api/artifacts, /api/items, /api/farming, /api/domains, /api/furnishing, /api/refresh
 *   * Zero external dependencies (Native Node.js) & CORS enabled
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const DATA_FILE = path.join(__dirname, 'paimon_data.json');
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
};

// Helper format nama ID (contoh: "teachings_of_light" -> "Teachings of Light")
function formatTitleCase(str) {
  if (!str) return str;
  return str.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
}

// Normalizer untuk pencarian ID / string fleksibel
function normalize(str) {
  return (str || '').toLowerCase().replace(/[\s\-_]/g, '');
}

// ==========================================
// 1. RESILIENT SCRAPER ENGINE
// ==========================================
async function fetchText(url) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}: Gagal memuat ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

// Deteksi Chunk JS secara cerdas melintasi beberapa halaman utama
async function resolveChunkUrl(pageUrls, regexPattern, contentKeyword) {
  const urls = Array.isArray(pageUrls) ? pageUrls : [pageUrls];
  for (const pageUrl of urls) {
    try {
      const html = await fetchText(pageUrl);
      const scripts = [...new Set(html.match(/_app\/immutable\/(?:chunks|pages|nodes|entry)\/[^"']+/g) || [])];
      
      // 1. Coba cocokkan dengan regex path file presisi
      for (const s of scripts) {
        if (regexPattern.test(s)) {
          return 'https://paimon.moe/' + s;
        }
      }

      // 2. Fallback: Cocokkan berdasarkan konten chunk jika nama file berubah di masa depan
      if (contentKeyword) {
        for (const s of scripts) {
          try {
            const content = await fetchText('https://paimon.moe/' + s);
            if (content.includes(contentKeyword)) {
              return 'https://paimon.moe/' + s;
            }
          } catch (e) {
            // continue checking next script
          }
        }
      }
    } catch (err) {
      // Continue to next pageUrl
    }
  }
  return null;
}

async function scrapeAllData() {
  try {
    console.log('[*] Menghubungi paimon.moe dan mendeteksi bundle data terbaru...');

    const [
      itemChunkUrl,
      tlChunkUrl,
      charChunkUrl,
      wpListChunkUrl,
      wpHelperChunkUrl,
      artChunkUrl,
      furnChunkUrl,
      domChunkUrl
    ] = await Promise.all([
      resolveChunkUrl(['https://paimon.moe/characters', 'https://paimon.moe/items', 'https://paimon.moe/'], /\/itemList-[a-z0-9]+\.js$/i, 'mystic_enhancement_ore'),
      resolveChunkUrl(['https://paimon.moe/timeline', 'https://paimon.moe/'], /\/timeline-[a-z0-9]+\.js$/i, 'showOnHome'),
      resolveChunkUrl(['https://paimon.moe/characters', 'https://paimon.moe/'], /\/characters-[a-z0-9]+\.js$/i, 'rarity:'),
      resolveChunkUrl(['https://paimon.moe/items', 'https://paimon.moe/'], /\/weaponList-[a-z0-9]+\.js$/i, 'wolfs_gravestone'),
      resolveChunkUrl(['https://paimon.moe/weapons'], /\/helper-[a-z0-9]+\.js$/i, 'dull_blade'),
      resolveChunkUrl(['https://paimon.moe/artifacts'], /\/en-[a-z0-9]+\.js$/i, 'setPiece:'),
      resolveChunkUrl(['https://paimon.moe/furnishing'], /\/en-[a-z0-9]+\.js$/i, 'category:'),
      resolveChunkUrl(['https://paimon.moe/artifacts', 'https://paimon.moe/'], /\/domain-[a-z0-9]+\.js$/i, 'midsummer_courtyard')
    ]);

    // A. Kamus Material & Item (500+ Items)
    const items = [];
    const itemMap = {};
    if (itemChunkUrl) {
      const jsItems = await fetchText(itemChunkUrl);
      const itemRegex = /(\w+):\{([^}]+)\}/g;
      let match;
      while ((match = itemRegex.exec(jsItems)) !== null) {
        const key = match[1];
        const body = match[2];
        const nameM = body.match(/name:"([^"]+)"/);
        const dayM = body.match(/day:\[([^\]]+)\]/);
        const rarityM = body.match(/rarity:(\d+)/);
        const parentM = body.match(/parent:"([^"]+)"/);

        if (nameM) {
          const itemObj = {
            id: key,
            name: nameM[1],
            rarity: rarityM ? parseInt(rarityM[1], 10) : null,
            farming_days: dayM ? dayM[1].split(',').map(d => d.replace(/"/g, '').trim()) : null,
            parent_material: parentM ? parentM[1] : null,
            icon: `https://paimon.moe/images/items/${key}.png`
          };
          if (key !== 'unknown' && key !== 'none') {
            items.push(itemObj);
          }
          itemMap[key] = itemObj;
        }
      }
    }

    // B. Timeline Events & Banners
    const events = [];
    if (tlChunkUrl) {
      const jsTl = await fetchText(tlChunkUrl);
      const tlBlocks = jsTl.split(/(?=\{name:)/);
      for (const block of tlBlocks) {
        const name = block.match(/name:"([^"]+)"/);
        const img = block.match(/image:"([^"]+)"/);
        const start = block.match(/start:"([^"]+)"/);
        const end = block.match(/end:"([^"]+)"/);
        const color = block.match(/color:"([^"]*)"/);
        const url = block.match(/url:"([^"]*)"/);

        if (name && img && start && end) {
          events.push({
            name: name[1],
            image: `https://paimon.moe/images/events/${img[1]}`,
            start_time: start[1],
            end_time: end[1],
            color: color ? color[1] : null,
            hoyolab_url: url ? url[1] : null
          });
        }
      }
    }

    // C. Karakter, Max Stats & Material Ascension
    const characters = [];
    if (charChunkUrl) {
      const jsChars = await fetchText(charChunkUrl);
      const charBlocks = jsChars.split(/(?=\b[a-z0-9_]+:\{id:)/);
      for (const block of charBlocks) {
        const cidM = block.match(/id:"([^"]+)"/);
        const nameM = block.match(/name:"([^"]+)"/);
        const rarityM = block.match(/rarity:(\d+)/);
        const weaponM = block.match(/weapon:t\.(\w+)/);
        const elementM = block.match(/element:a\.(\w+)/);
        const hpM = block.match(/hp:(\d+)/);
        const atkM = block.match(/atk:(\d+)/);
        const defM = block.match(/def:(\d+)/);
        const booksM = block.match(/book:\[([^\]]+)\]/);
        const bossM = block.match(/boss:e\.(\w+)/);
        const matsM = block.match(/material:\[([^\]]+)\]/);

        if (cidM && nameM && rarityM && weaponM) {
          const cid = cidM[1];
          const talentBooks = booksM ? booksM[1].split(',').map(b => {
            const clean = b.replace('e.', '').trim();
            return itemMap[clean] ? itemMap[clean].name : formatTitleCase(clean);
          }) : [];

          const commonMats = matsM ? matsM[1].split(',').map(m => {
            const clean = m.replace('e.', '').trim();
            return itemMap[clean] ? itemMap[clean].name : formatTitleCase(clean);
          }) : [];

          const bossMat = bossM ? (itemMap[bossM[1].trim()] ? itemMap[bossM[1].trim()].name : formatTitleCase(bossM[1].trim())) : null;

          // Parsing 6 Fase Ascension Karakter
          const ascensionPhases = [];
          const ascMatch = block.match(/ascension:\[([\s\S]*?)\]\s*,\s*material:/);
          if (ascMatch) {
            const phaseBlocks = ascMatch[1].split(/\{items:\[/);
            for (const pb of phaseBlocks) {
              if (!pb.includes('mora:')) continue;
              const moraM = pb.match(/mora:([0-9e\.]+)/);
              const mora = moraM ? eval(moraM[1]) : 0;
              const itemEntries = pb.match(/\{item:e\.([a-z0-9_]+),amount:([0-9]+|null)\}/g) || [];
              const phaseItems = [];
              for (const ie of itemEntries) {
                const im = ie.match(/item:e\.([a-z0-9_]+),amount:([0-9]+|null)/);
                if (im && im[1] !== 'none') {
                  const itemKey = im[1];
                  phaseItems.push({
                    item_id: itemKey,
                    item_name: itemMap[itemKey] ? itemMap[itemKey].name : formatTitleCase(itemKey),
                    amount: im[2] === 'null' ? null : parseInt(im[2], 10)
                  });
                }
              }
              ascensionPhases.push({
                mora: mora,
                items: phaseItems
              });
            }
          }

          characters.push({
            id: cid,
            name: nameM[1],
            rarity: parseInt(rarityM[1], 10),
            element: elementM ? elementM[1] : 'unknown',
            weapon_type: weaponM[1],
            max_stats: {
              hp: hpM ? parseInt(hpM[1], 10) : null,
              atk: atkM ? parseInt(atkM[1], 10) : null,
              def: defM ? parseInt(defM[1], 10) : null
            },
            talent_and_materials: {
              talent_books: talentBooks,
              weekly_boss_material: bossMat,
              common_materials: commonMats
            },
            ascension_materials: ascensionPhases,
            icon: `https://paimon.moe/images/characters/${cid}.png`
          });
        }
      }
    }

    // D. Senjata (Weapons) - Menggabungkan Base ATK, Substat, Pasif Skill & Ascension
    const weapons = [];
    const wpListMap = {};
    if (wpListChunkUrl) {
      const jsWpList = await fetchText(wpListChunkUrl);
      const listBlocks = jsWpList.split(/(?=\{id:|\b[a-zA-Z0-9_]+:\{name:|\b"[a-zA-Z0-9_\-]+":\{name:)/);
      for (const block of listBlocks) {
        const widM = block.match(/id:"([^"]+)"/);
        const nameM = block.match(/name:"([^"]+)"/);
        const atkM = block.match(/atk:(\d+)/);
        const secM = block.match(/secondary:"([^"]+)"/);
        const typeM = block.match(/type:t\.(\w+)/);
        const sourceM = block.match(/source:"([^"]+)"/);

        if (widM) {
          const wid = widM[1];
          const ascPhases = [];
          const ascMatch = block.match(/ascension:\[([\s\S]*?)\]\s*\}\s*,/);
          if (ascMatch) {
            const pbs = ascMatch[1].split(/\{items:\[/);
            for (const pb of pbs) {
              if (!pb.includes('mora:')) continue;
              const moraM = pb.match(/mora:([0-9e\.]+)/);
              const mora = moraM ? eval(moraM[1]) : 0;
              const itemEntries = pb.match(/\{item:e\.([a-z0-9_]+),amount:([0-9]+)\}/g) || [];
              const pItems = [];
              for (const ie of itemEntries) {
                const im = ie.match(/item:e\.([a-z0-9_]+),amount:([0-9]+)/);
                if (im) {
                  const iKey = im[1];
                  pItems.push({
                    item_id: iKey,
                    item_name: itemMap[iKey] ? itemMap[iKey].name : formatTitleCase(iKey),
                    amount: parseInt(im[2], 10)
                  });
                }
              }
              ascPhases.push({
                mora: mora,
                items: pItems
              });
            }
          }

          wpListMap[wid] = {
            name: nameM ? nameM[1] : null,
            base_atk: atkM ? parseInt(atkM[1], 10) : null,
            secondary_stat: secM ? secM[1] : null,
            type: typeM ? typeM[1] : null,
            source: sourceM ? sourceM[1] : null,
            ascension_materials: ascPhases
          };
        }
      }
    }

    if (wpHelperChunkUrl) {
      const jsWpHelper = await fetchText(wpHelperChunkUrl);
      const helperBlocks = jsWpHelper.split(/(?=\{id:)/);
      for (const hb of helperBlocks) {
        if (!hb.startsWith('{id:') || !hb.includes('rarity:') || !hb.includes('type:')) continue;
        const widM = hb.match(/id:"([^"]+)"/);
        const nameM = hb.match(/name:"([^"]+)"/);
        const typeM = hb.match(/type:"([^"]+)"/);
        const rarityM = hb.match(/rarity:(\d+)/);
        const descM = hb.match(/description:(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|`((?:\\.|[^`\\])*)`)/);
        const skillNameM = hb.match(/skill:\{name:(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|`((?:\\.|[^`\\])*)`)/);
        const skillDescM = hb.match(/description:(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|`((?:\\.|[^`\\])*)`)/g);

        if (widM && nameM && typeM && rarityM) {
          const wid = widM[1];
          let skill = null;
          if (skillNameM) {
            const sName = skillNameM[1] || skillNameM[2] || skillNameM[3];
            let skillDesc = '';
            if (skillDescM && skillDescM.length >= 2) {
              const sMatch = skillDescM[1].match(/description:(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|`((?:\\.|[^`\\])*)`)/);
              if (sMatch) {
                skillDesc = (sMatch[1] || sMatch[2] || sMatch[3] || '').replace(/<[^>]+>/g, '');
              }
            }
            skill = {
              name: sName,
              description: skillDesc
            };
          }

          const listData = wpListMap[wid] || {};
          const desc = descM ? (descM[1] || descM[2] || descM[3] || '') : '';

          weapons.push({
            id: wid,
            name: nameM[1],
            type: typeM[1],
            rarity: parseInt(rarityM[1], 10),
            base_atk: listData.base_atk || null,
            secondary_stat: listData.secondary_stat || null,
            source: listData.source || 'unknown',
            description: desc,
            skill: skill,
            ascension_materials: listData.ascension_materials || [],
            icon: `https://paimon.moe/images/weapons/${wid}.png`
          });
        }
      }
    }

    // E. Artefak (Artifacts) - Dilengkapi 5 Piece Data & Icon URLs
    const artifacts = [];
    if (artChunkUrl) {
      const jsArt = await fetchText(artChunkUrl);
      const artBlocks = jsArt.split(/(?=\{id:)/);
      for (const block of artBlocks) {
        if (!block.startsWith('{id:') || !block.includes('bonuses:')) continue;
        const aidM = block.match(/id:"([^"]+)"/);
        const nameM = block.match(/name:"([^"]+)"/);
        const setPieceM = block.match(/setPiece:\[([^\]]+)\]/);
        const bonusesM = block.match(/bonuses:\[([\s\S]*?)\]\s*,\s*rarity:/);
        const rarityM = block.match(/rarity:\[([^\]]+)\]/);
        const domainM = block.match(/domain:"([^"]+)"/);
        const setsM = block.match(/sets:\{([^}]+)\}/);

        if (aidM && nameM) {
          const aid = aidM[1];
          let bonuses = [];
          if (bonusesM) {
            const rawBonuses = bonusesM[1].match(/"([^"\\]*(?:\\.[^"\\]*)*)"/g) || [];
            bonuses = rawBonuses.map(b => JSON.parse(b));
          }
          const rarities = rarityM ? rarityM[1].split(',').map(r => parseInt(r.trim(), 10)) : [3, 4, 5];
          const setPieces = setPieceM ? setPieceM[1].split(',').map(s => parseInt(s.trim(), 10)) : [2, 4];

          let piecesObj = null;
          if (setsM) {
            const body = setsM[1];
            const gM = body.match(/goblet:"([^"]+)"/);
            const pM = body.match(/plume:"([^"]+)"/);
            const cM = body.match(/circlet:"([^"]+)"/);
            const fM = body.match(/flower:"([^"]+)"/);
            const sM = body.match(/sands:"([^"]+)"/);
            piecesObj = {
              flower: fM ? fM[1] : null,
              plume: pM ? pM[1] : null,
              sands: sM ? sM[1] : null,
              goblet: gM ? gM[1] : null,
              circlet: cM ? cM[1] : null
            };
          }

          artifacts.push({
            id: aid,
            name: nameM[1],
            set_pieces: setPieces,
            rarity: rarities,
            domain: domainM ? domainM[1] : null,
            set_bonuses: bonuses,
            pieces: piecesObj,
            icons: {
              flower: `https://paimon.moe/images/artifacts/${aid}_flower.png`,
              plume: `https://paimon.moe/images/artifacts/${aid}_plume.png`,
              sands: `https://paimon.moe/images/artifacts/${aid}_sands.png`,
              goblet: `https://paimon.moe/images/artifacts/${aid}_goblet.png`,
              circlet: `https://paimon.moe/images/artifacts/${aid}_circlet.png`
            }
          });
        }
      }
    }

    // F. Furnishing (750+ Teapot Furnishings & Companions)
    const furnishings = [];
    if (furnChunkUrl) {
      const jsFurn = await fetchText(furnChunkUrl);
      const furnBlocks = jsFurn.split(/(?=\b[a-zA-Z0-9_]+=\{id:)/);
      for (const block of furnBlocks) {
        const fidM = block.match(/id:"([^"]+)"/);
        const fnameM = block.match(/name:"([^"]+)"/);
        const loadM = block.match(/load:(\d+)/);
        const energyM = block.match(/energy:(\d+)/);
        const catM = block.match(/category:\{category:"([^"]+)",type:"([^"]*)"\}/);

        if (fidM && fnameM) {
          furnishings.push({
            id: fidM[1],
            name: fnameM[1],
            load: loadM ? parseInt(loadM[1], 10) : null,
            energy: energyM ? parseInt(energyM[1], 10) : null,
            category: catM ? catM[1] : 'General',
            type: catM ? catM[2] : '',
            icon: `https://paimon.moe/images/furnishing/${fidM[1]}.png`
          });
        }
      }
    }

    // G. Domain Complexes
    const domains = [];
    if (domChunkUrl) {
      const jsDom = await fetchText(domChunkUrl);
      const domBlocks = jsDom.split(/(?=\b[a-z0-9_]+:\{name:)/);
      for (const db of domBlocks) {
        const dkeyM = db.match(/^([a-z0-9_]+):\{name:"([^"]+)"/);
        if (dkeyM) {
          const dkey = dkeyM[1];
          const dname = dkeyM[2];
          const subLevels = [];
          const subMatches = db.match(/\{s:\d+,id:"[^"]+",name:"[^"]+",ar:\d+,level:\d+[^}]+\}/g) || [];
          for (const sm of subMatches) {
            const subIdM = sm.match(/id:"([^"]+)"/);
            const subNameM = sm.match(/name:"([^"]+)"/);
            const arM = sm.match(/ar:(\d+)/);
            const lvlM = sm.match(/level:(\d+)/);
            if (subIdM && subNameM) {
              subLevels.push({
                id: subIdM[1],
                name: subNameM[1],
                ar: arM ? parseInt(arM[1], 10) : null,
                level: lvlM ? parseInt(lvlM[1], 10) : null
              });
            }
          }
          domains.push({
            id: dkey,
            name: dname,
            total_levels: subLevels.length,
            levels: subLevels
          });
        }
      }
    }

    // H. Jadwal Rotasi Farming Harian
    const farmingSchedule = {
      monday_thursday: items.filter(i => i.farming_days && (i.farming_days.includes('monday') || i.farming_days.includes('thursday'))),
      tuesday_friday: items.filter(i => i.farming_days && (i.farming_days.includes('tuesday') || i.farming_days.includes('friday'))),
      wednesday_saturday: items.filter(i => i.farming_days && (i.farming_days.includes('wednesday') || i.farming_days.includes('saturday'))),
      sunday: "Semua domain material terbuka bebas pada hari Minggu."
    };

    const result = {
      metadata: {
        creator: "Lann",
        source: "https://paimon.moe",
        version: "2.0",
        total_events: events.length,
        total_characters: characters.length,
        total_weapons: weapons.length,
        total_artifacts: artifacts.length,
        total_items: items.length,
        total_furnishings: furnishings.length,
        total_domains: domains.length,
        last_updated: new Date().toISOString()
      },
      timeline_events: events,
      characters: characters,
      weapons: weapons,
      artifacts: artifacts,
      items: items,
      furnishings: furnishings,
      domains: domains,
      farming_schedule: farmingSchedule
    };

    // Simpan file cache jika data valid
    if (characters.length > 0 && weapons.length > 0) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(result, null, 2), 'utf-8');
      console.log(`[✓] Berhasil menyimpan database lengkap ke: ${DATA_FILE}`);
    }
    return result;
  } catch (err) {
    console.error(`[!] Terjadi kendala saat live scrape: ${err.message}`);
    // Auto fallback ke file lokal jika gagal scrape live
    if (fs.existsSync(DATA_FILE)) {
      console.warn("[i] Menggunakan database cache lokal terakhir sebagai fallback aman.");
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
    throw err;
  }
}

// Mengambil data dari cache file atau live scrape
async function getCachedOrFreshData() {
  if (fs.existsSync(DATA_FILE)) {
    try {
      const content = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (parsed.characters && parsed.characters.length > 0 && parsed.weapons && parsed.weapons.length > 0) {
        return parsed;
      }
    } catch (e) {
      console.warn("[!] Gagal membaca cache lokal, memulai live scrape...");
    }
  }
  return await scrapeAllData();
}

// ==========================================
// 2. REST API SERVER (ROBUST & RESILIENT)
// ==========================================
function startServer(port = 3000) {
  let cache = null;

  const server = http.createServer(async (req, res) => {
    // CORS Support
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
    const query = Object.fromEntries(parsedUrl.searchParams.entries());

    const sendJson = (statusCode, data) => {
      res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data, null, 2));
    };

    try {
      if (!cache) {
        cache = await getCachedOrFreshData();
      }

      // Root Documentation
      if (pathname === '/' || pathname === '/api') {
        return sendJson(200, {
          message: "Paimon.moe REST API by Lann (v2.0 Full Edition)",
          creator: cache.metadata.creator,
          endpoints: {
            "GET /api/all": "Mengambil seluruh database lengkap dalam 1 file JSON",
            "GET /api/timeline": "Mengambil timeline event & banner aktif/mendatang (?search=)",
            "GET /api/characters": "Mengambil semua karakter (?element=&weapon=&rarity=&search=)",
            "GET /api/characters/:id": "Mengambil detail karakter berdasarkan ID atau Nama",
            "GET /api/weapons": "Mengambil daftar senjata (?type=&rarity=&search=)",
            "GET /api/weapons/:id": "Mengambil detail senjata berdasarkan ID atau Nama",
            "GET /api/artifacts": "Mengambil set artefak (?search=)",
            "GET /api/artifacts/:id": "Mengambil detail artefak berdasarkan ID atau Nama",
            "GET /api/items": "Mengambil katalog material & item (?rarity=&day=&search=)",
            "GET /api/items/:id": "Mengambil detail item material berdasarkan ID atau Nama",
            "GET /api/farming": "Mengambil jadwal rotasi domain harian (?day=monday/tuesday/wednesday/etc)",
            "GET /api/domains": "Mengambil daftar kompleks domain Genshin (?search=)",
            "GET /api/furnishing": "Mengambil daftar perabotan Serenitea Pot (?category=&search=)",
            "GET /api/refresh": "Trigger live scrape ulang untuk memperbarui cache"
          },
          summary: {
            total_events: cache.metadata.total_events,
            total_characters: cache.metadata.total_characters,
            total_weapons: cache.metadata.total_weapons,
            total_artifacts: cache.metadata.total_artifacts,
            total_items: cache.metadata.total_items,
            total_furnishings: cache.metadata.total_furnishings,
            total_domains: cache.metadata.total_domains,
            last_updated: cache.metadata.last_updated
          }
        });
      }

      // Force Refresh Scrape
      if (pathname === '/api/refresh') {
        cache = await scrapeAllData();
        return sendJson(200, {
          success: true,
          message: "Data berhasil di-scrape ulang dan cache diperbarui!",
          metadata: cache.metadata
        });
      }

      // All Data
      if (pathname === '/api/all') {
        return sendJson(200, cache);
      }

      // Timeline
      if (pathname === '/api/timeline') {
        let events = cache.timeline_events || [];
        if (query.search) {
          const s = query.search.toLowerCase();
          events = events.filter(e => e.name.toLowerCase().includes(s));
        }
        return sendJson(200, {
          creator: cache.metadata.creator,
          total: events.length,
          data: events
        });
      }

      // Characters List
      if (pathname === '/api/characters') {
        let chars = cache.characters || [];
        if (query.element) chars = chars.filter(c => c.element.toLowerCase() === query.element.toLowerCase());
        if (query.weapon) chars = chars.filter(c => c.weapon_type.toLowerCase() === query.weapon.toLowerCase());
        if (query.rarity) chars = chars.filter(c => c.rarity === parseInt(query.rarity, 10));
        if (query.search) {
          const s = normalize(query.search);
          chars = chars.filter(c => normalize(c.name).includes(s) || normalize(c.id).includes(s));
        }
        return sendJson(200, {
          creator: cache.metadata.creator,
          total: chars.length,
          data: chars
        });
      }

      // Single Character (/api/characters/:id) - Flexible Matcher
      const charMatch = pathname.match(/^\/api\/characters\/([a-z0-9_\-\s]+)$/i);
      if (charMatch) {
        const target = normalize(charMatch[1]);
        const found = (cache.characters || []).find(c => normalize(c.id) === target || normalize(c.name) === target);
        if (!found) return sendJson(404, { error: `Karakter '${charMatch[1]}' tidak ditemukan.` });
        return sendJson(200, { creator: cache.metadata.creator, data: found });
      }

      // Weapons List
      if (pathname === '/api/weapons') {
        let weaps = cache.weapons || [];
        if (query.type) weaps = weaps.filter(w => w.type.toLowerCase() === query.type.toLowerCase());
        if (query.rarity) weaps = weaps.filter(w => w.rarity === parseInt(query.rarity, 10));
        if (query.search) {
          const s = normalize(query.search);
          weaps = weaps.filter(w => normalize(w.name).includes(s) || normalize(w.id).includes(s));
        }
        return sendJson(200, {
          creator: cache.metadata.creator,
          total: weaps.length,
          data: weaps
        });
      }

      // Single Weapon (/api/weapons/:id)
      const weapMatch = pathname.match(/^\/api\/weapons\/([a-z0-9_\-\s]+)$/i);
      if (weapMatch) {
        const target = normalize(weapMatch[1]);
        const found = (cache.weapons || []).find(w => normalize(w.id) === target || normalize(w.name) === target);
        if (!found) return sendJson(404, { error: `Senjata '${weapMatch[1]}' tidak ditemukan.` });
        return sendJson(200, { creator: cache.metadata.creator, data: found });
      }

      // Artifacts List
      if (pathname === '/api/artifacts') {
        let arts = cache.artifacts || [];
        if (query.search) {
          const s = normalize(query.search);
          arts = arts.filter(a => normalize(a.name).includes(s) || normalize(a.id).includes(s));
        }
        return sendJson(200, {
          creator: cache.metadata.creator,
          total: arts.length,
          data: arts
        });
      }

      // Single Artifact (/api/artifacts/:id)
      const artMatch = pathname.match(/^\/api\/artifacts\/([a-z0-9_\-\s]+)$/i);
      if (artMatch) {
        const target = normalize(artMatch[1]);
        const found = (cache.artifacts || []).find(a => normalize(a.id) === target || normalize(a.name) === target);
        if (!found) return sendJson(404, { error: `Set artefak '${artMatch[1]}' tidak ditemukan.` });
        return sendJson(200, { creator: cache.metadata.creator, data: found });
      }

      // Items List
      if (pathname === '/api/items') {
        let itemsList = cache.items || [];
        if (query.rarity) itemsList = itemsList.filter(i => i.rarity === parseInt(query.rarity, 10));
        if (query.day) {
          const d = query.day.toLowerCase();
          itemsList = itemsList.filter(i => i.farming_days && i.farming_days.includes(d));
        }
        if (query.search) {
          const s = normalize(query.search);
          itemsList = itemsList.filter(i => normalize(i.name).includes(s) || normalize(i.id).includes(s));
        }
        return sendJson(200, {
          creator: cache.metadata.creator,
          total: itemsList.length,
          data: itemsList
        });
      }

      // Single Item (/api/items/:id)
      const itemMatch = pathname.match(/^\/api\/items\/([a-z0-9_\-\s]+)$/i);
      if (itemMatch) {
        const target = normalize(itemMatch[1]);
        const found = (cache.items || []).find(i => normalize(i.id) === target || normalize(i.name) === target);
        if (!found) return sendJson(404, { error: `Item '${itemMatch[1]}' tidak ditemukan.` });
        return sendJson(200, { creator: cache.metadata.creator, data: found });
      }

      // Farming Schedule (/api/farming)
      if (pathname === '/api/farming') {
        const schedule = cache.farming_schedule || {};
        if (query.day) {
          const day = query.day.toLowerCase();
          if (day === 'monday' || day === 'thursday' || day === 'mon' || day === 'thu') {
            return sendJson(200, { day: "Monday / Thursday", data: schedule.monday_thursday });
          }
          if (day === 'tuesday' || day === 'friday' || day === 'tue' || day === 'fri') {
            return sendJson(200, { day: "Tuesday / Friday", data: schedule.tuesday_friday });
          }
          if (day === 'wednesday' || day === 'saturday' || day === 'wed' || day === 'sat') {
            return sendJson(200, { day: "Wednesday / Saturday", data: schedule.wednesday_saturday });
          }
          if (day === 'sunday' || day === 'sun') {
            return sendJson(200, { day: "Sunday", message: schedule.sunday });
          }
        }
        return sendJson(200, {
          creator: cache.metadata.creator,
          data: schedule
        });
      }

      // Domains List (/api/domains)
      if (pathname === '/api/domains') {
        let doms = cache.domains || [];
        if (query.search) {
          const s = normalize(query.search);
          doms = doms.filter(d => normalize(d.name).includes(s) || normalize(d.id).includes(s));
        }
        return sendJson(200, {
          creator: cache.metadata.creator,
          total: doms.length,
          data: doms
        });
      }

      // Furnishing List (/api/furnishing)
      if (pathname === '/api/furnishing') {
        let furns = cache.furnishings || [];
        if (query.category) furns = furns.filter(f => f.category.toLowerCase() === query.category.toLowerCase());
        if (query.search) {
          const s = normalize(query.search);
          furns = furns.filter(f => normalize(f.name).includes(s) || normalize(f.id).includes(s));
        }
        return sendJson(200, {
          creator: cache.metadata.creator,
          total: furns.length,
          data: furns
        });
      }

      // 404 Route
      return sendJson(404, {
        error: "Route tidak ditemukan",
        hint: "Kunjungi GET /api untuk melihat dokumentasi endpoint yang tersedia."
      });
    } catch (err) {
      console.error(err);
      return sendJson(500, { error: "Internal Server Error", detail: err.message });
    }
  });

  // Handle Port Conflict EADDRINUSE Gracefully
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n[!] Error: Port ${port} sedang digunakan oleh aplikasi lain!`);
      console.log(`[i] Coba jalankan dengan port alternatif: node index.js --serve --port ${port + 1}\n`);
      process.exit(1);
    } else {
      console.error("Server Error:", err);
    }
  });

  server.listen(port, () => {
    console.log("================================================================");
    console.log(`🚀 REST API SERVER AKTIF DI: http://localhost:${port}`);
    console.log("   Creator: Lann");
    console.log("================================================================");
    console.log("📌 Endpoint yang tersedia:");
    console.log(`   -> Dokumentasi API : http://localhost:${port}/api`);
    console.log(`   -> Semua Data      : http://localhost:${port}/api/all`);
    console.log(`   -> Timeline Banner : http://localhost:${port}/api/timeline`);
    console.log(`   -> Filter Karakter : http://localhost:${port}/api/characters?element=electro&rarity=5`);
    console.log(`   -> Detail Karakter : http://localhost:${port}/api/characters/raiden_shogun`);
    console.log(`   -> Filter Senjata  : http://localhost:${port}/api/weapons?type=sword&rarity=5`);
    console.log(`   -> Set Artefak     : http://localhost:${port}/api/artifacts`);
    console.log(`   -> Katalog Items   : http://localhost:${port}/api/items`);
    console.log(`   -> Jadwal Farming  : http://localhost:${port}/api/farming?day=monday`);
    console.log(`   -> Domain Genshin  : http://localhost:${port}/api/domains`);
    console.log(`   -> Furnishing Pot  : http://localhost:${port}/api/furnishing`);
    console.log(`   -> Refresh Scrape  : http://localhost:${port}/api/refresh`);
    console.log("================================================================");
    console.log("Tekan Ctrl + C untuk menghentikan server.");
  });
}

// ==========================================
// 3. CLI HANDLER
// ==========================================
async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Paimon.moe Scraper & REST API CLI (Production Ready - Full Edition)
Creator: Lann

Penggunaan:
  node index.js               Scrape data & tampilkan preview JSON ringkas
  node index.js --all         Scrape data & tampilkan seluruh JSON
  node index.js --serve       Jalankan REST API Server (port default: 3000)
  node index.js --port 8080   Jalankan REST API Server dengan custom port

Endpoint REST API:
  GET /api                    Dokumentasi & Ringkasan Metadata
  GET /api/all                Seluruh Data JSON Lengkap
  GET /api/timeline           Event & Banner Timeline (?search=)
  GET /api/characters         Daftar Karakter (?element=&weapon=&rarity=&search=)
  GET /api/characters/:id     Detail Karakter (Bisa pakai ID atau Nama)
  GET /api/weapons            Daftar Senjata (?type=&rarity=&search=)
  GET /api/weapons/:id        Detail Senjata (Bisa pakai ID atau Nama)
  GET /api/artifacts          Daftar Artefak (?search=)
  GET /api/artifacts/:id      Detail Artefak (Bisa pakai ID atau Nama)
  GET /api/items              Katalog Material & Item (?rarity=&day=&search=)
  GET /api/items/:id          Detail Item (Bisa pakai ID atau Nama)
  GET /api/farming            Jadwal Rotasi Farming Harian (?day=monday/...)
  GET /api/domains            Daftar Kompleks Domain Genshin (?search=)
  GET /api/furnishing         Daftar Perabotan Teapot (?category=&search=)
  GET /api/refresh            Scrape Ulang Data Secara Otomatis
    `);
    return;
  }

  // Cek apakah user menjalankan mode Server
  const isServe = args.includes('--serve') || args.includes('--server') || args.includes('-s') || args.includes('--port');
  if (isServe) {
    let port = 3000;
    const portIndex = args.indexOf('--port');
    if (portIndex !== -1 && args[portIndex + 1]) {
      port = parseInt(args[portIndex + 1], 10) || 3000;
    }
    startServer(port);
    return;
  }

  // Mode CLI Scraper
  const showAll = args.includes('--all');
  const allData = await scrapeAllData();

  if (showAll) {
    console.log(JSON.stringify(allData, null, 2));
  } else {
    const previewData = {
      metadata: allData.metadata,
      preview_notice: "Menampilkan sampel data per kategori. Data lengkap tersimpan di paimon_data.json",
      sample_timeline_events: allData.timeline_events.slice(0, 2),
      sample_characters: allData.characters.slice(0, 2),
      sample_weapons: allData.weapons.slice(0, 2),
      sample_artifacts: allData.artifacts.slice(0, 2),
      sample_items: allData.items.slice(0, 2),
      sample_domains: allData.domains.slice(0, 2)
    };
    console.log(JSON.stringify(previewData, null, 2));
    console.log(`\n[INFO] File lengkap tersimpan di: ${DATA_FILE}`);
    console.log("[INFO] Gunakan 'node index.js --serve' untuk menyalakan REST API Web Server.");
    console.log("[INFO] Gunakan 'node index.js --all' jika ingin menampilkan seluruh JSON tanpa dipotong.");
  }
}

main().catch(err => {
  console.error("Error:", err);
  process.exit(1);
});
