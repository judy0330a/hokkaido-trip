// Phase A of the spot photos: search Wikimedia Commons for every spot (runs in GitHub Actions, which can reach Commons).
// Only freely licensed files (CC0 / public domain / CC BY / CC BY-SA), real photos (no drawings, maps, logos),
// at least 1000 px wide, and the file's title / categories / description must name the place (the `must` pattern) –
// a merely similar-looking picture is never taken. Top candidates are saved as small previews for a person to check.
//   node scripts/find-images.js <outdir>
'use strict';
const fs = require('fs'), path = require('path');
const out = process.argv[2] || 'img/_review';
fs.mkdirSync(out, { recursive: true });
const UA = 'hokkaido-trip-image-check/1.0 (GitHub Actions; personal travel notebook)';
// id → search words (Japanese, English, Chinese) and the words the file MUST carry to count as this place
const Q = {
  0: { q: ['Otaru Canal winter', '小樽運河 冬', 'Otaru Canal snow'], must: /otaru.?canal|小樽運河/i },
  1: { q: ['Grids Premium Hotel Otaru'], must: /grids/i },
  2: { q: ['藪半 小樽', 'Yabuhan Otaru soba'], must: /yabuhan|藪半/i },
  3: { q: ['渡海家 小樽'], must: /渡海家/i },
  4: { q: ['Sankaku Market Otaru', '三角市場 小樽'], must: /sankaku|三角市場/i },
  5: { q: ['滝波食堂 小樽', 'Takinami shokudo Otaru'], must: /滝波|takinami/i },
  6: { q: ['Kitakaro Otaru', '北菓楼 小樽', 'Rokkatei Otaru'], must: /kitakaro|北菓楼|rokkatei|六花亭/i },
  7: { q: ['Otaru Music Box Museum', '小樽オルゴール堂', 'Sakaimachi street Otaru'], must: /music.?box|オルゴール|sakaimachi|堺町/i },
  8: { q: ['Mount Tengu Otaru', '天狗山 小樽', 'Tenguyama ropeway Otaru'], must: /tengu|天狗山/i },
  9: { q: ['Hokkaido University winter', '北海道大学 冬', 'Hokkaido University ginkgo'], must: /hokkaido.?univ|北海道大学/i },
  10: { q: ['Daimaru Sapporo', '大丸札幌店'], must: /daimaru|大丸/i },
  11: { q: ['JR Tower Sapporo', 'JRタワー 札幌', 'T38 Sapporo observatory'], must: /jr.?tower|jrタワー|t38/i },
  12: { q: ['Torikizoku', '鳥貴族'], must: /torikizoku|鳥貴族/i },
  13: { q: ['Asahiyama Zoo penguin walk', '旭山動物園 ペンギン', 'Asahiyama Zoo winter'], must: /asahiyama|旭山動物園/i },
  14: { q: ['Soup curry Sapporo', 'スープカレー 札幌'], must: /soup.?curry|スープカレー/i },
  15: { q: ['Sapporo Curb Market', '札幌場外市場', 'Sapporo jogai ichiba'], must: /curb.?market|場外市場|jogai/i },
  16: { q: ['Hokkaido Shrine winter', '北海道神宮 冬', 'Hokkaido Jingu snow'], must: /hokkaid[oō].?(shrine|jingu)|北海道神宮/i },
  17: { q: ['六花亭 神宮茶屋', 'Rokkatei Jingu chaya'], must: /神宮茶屋|jingu.?chaya/i },
  18: { q: ['Tanukikoji Sapporo', '狸小路 札幌', 'Tanuki koji shopping street'], must: /tanuki.?k[oō]ji|狸小路/i },
  19: { q: ['Sapporo Clock Tower winter', '札幌市時計台 冬', 'Sapporo Clock Tower snow'], must: /clock.?tower|時計台/i },
  20: { q: ['Sapporo Munich Christmas Market', 'ミュンヘン・クリスマス市 札幌', 'Odori Park Christmas Sapporo'], must: /christmas|クリスマス/i },
  21: { q: ['禅 すき焼き 札幌'], must: /すき焼|sukiyaki/i },
  22: { q: ['Jozankei Gensen Park', '定山渓 源泉公園', 'Jozankei Tsukimi bridge', '定山渓 月見橋'], must: /jozankei|定山渓/i },
  23: { q: ['Hoheikyo Onsen', '豊平峡温泉'], must: /hoheikyo|豊平峡/i },
  24: { q: ['根室花まる 札幌', 'Nemuro Hanamaru sushi', 'Toriton sushi'], must: /花まる|hanamaru|toriton|トリトン/i },
  25: { q: ['Mount Moiwa night view', '藻岩山 夜景', 'Moiwayama Sapporo'], must: /moiwa|藻岩/i },
  26: { q: ['The Windsor Toya', '乃の風リゾート', 'Nonokaze resort Toya'], must: /乃の風|nonokaze/i },
  27: { q: ['うなぎ 二葉 札幌'], must: /二葉/i },
  28: { q: ['Sapporo Station winter', '札幌駅 冬', 'Sapporo Station south exit'], must: /sapporo.?station|札幌駅/i },
  29: { q: ['Solaria Nishitetsu Hotel Sapporo', 'ソラリア西鉄ホテル札幌'], must: /solaria|ソラリア/i },
  30: { q: ['Ichigen ramen New Chitose', '一幻 新千歳', 'Kikuyo shokudo'], must: /一幻|ichigen|きくよ|kikuyo/i },
  // second, wider search (2026-12-08) for the spots that had no usable photo, and the hotels of the stays tab
  ...(process.env.WIDE ? {
    1: { q: ['Grids hotel', 'Grids Otaru', 'グリッズ', 'Grids premium'], must: /grids|グリッズ/i },
    3: { q: ['渡海家', 'Tokaiya Otaru', '小樽 渡海家 海鮮'], must: /渡海家|tokaiya/i },
    17: { q: ['六花亭 神宮茶屋', '神宮茶屋 北海道神宮', '判官さま 六花亭', 'Rokkatei Hokkaido Shrine', 'Jingu chaya Sapporo'], must: /神宮茶屋|jingu.?chaya|判官さま|hangan.?sama/i },
    21: { q: ['禅 すき焼き 札幌', 'すき焼き 禅 札幌', 'Zen sukiyaki Sapporo'], must: /(禅|zen).*(すき焼|sukiyaki)|(すき焼|sukiyaki).*(禅|zen)/i },
    26: { q: ['Nonokaze', '乃の風', 'Toya Nonokaze', 'Nonokaze resort'], must: /乃の風|nonokaze/i },
    27: { q: ['うなぎ 二葉 札幌', '二葉 うなぎ', 'Futaba unagi Sapporo'], must: /二葉|futaba/i },
    29: { q: ['Solaria Nishitetsu Hotel', 'Nishitetsu Hotel Sapporo', 'ソラリア西鉄ホテル', 'Solaria Sapporo'], must: /solaria|ソラリア|nishitetsu|西鉄/i },
    30: { q: ['えびそば一幻', 'Ebisoba Ichigen', '一幻 ラーメン', 'Ichigen ramen Sapporo', 'きくよ食堂', 'Kikuyo shokudo'], must: /一幻|ichigen|きくよ|kikuyo/i },
    h1: { q: ['Via Inn', 'Via Inn Sapporo', 'ヴィアイン', 'Via Inn Prime'], must: /via.?inn|ヴィアイン/i },
  } : {}),
  // third search (2026-12-09), hotels only: full official names in Japanese / English; the file must name the hotel AND its city
  ...(process.env.HOTEL3 ? {
    1: { q: ['グリッズプレミアムホテル小樽', 'GRIDS PREMIUM HOTEL OTARU', 'Grids Premium Hotel Otaru'], must: /(grids|グリッズ)[\s\S]*(otaru|小樽)|(otaru|小樽)[\s\S]*(grids|グリッズ)/i },
    h1: { q: ['ヴィアイン札幌大通', 'Via Inn Sapporo Odori', 'ヴィアイン 札幌', 'Via Inn Sapporo'], must: /(via.?inn|ヴィアイン)[\s\S]*(sapporo|札幌)|(sapporo|札幌)[\s\S]*(via.?inn|ヴィアイン)/i },
    26: { q: ['乃の風リゾート', '洞爺 乃の風', 'Toya Nonokaze Resort', 'Lake Toya Nonokaze'], must: /乃の風|nonokaze/i },
    29: { q: ['ソラリア西鉄ホテル札幌', 'Solaria Nishitetsu Hotel Sapporo', '西鉄ホテル 札幌', 'Solaria Sapporo'], must: /(solaria|ソラリア|西鉄|nishitetsu)[\s\S]*(sapporo|札幌)|(sapporo|札幌)[\s\S]*(solaria|ソラリア|西鉄|nishitetsu)/i },
  } : {}),
};
const ONLY = process.env.HOTEL3 ? ['1', 'h1', '26', '29'] : process.env.WIDE ? (process.env.ONLY || '1,3,17,21,26,27,29,30,h1').split(',') : null;
const OKLIC = /^(cc0|public domain|pd|cc by(-sa)? ?\d(\.\d)?( [a-z]+)?|cc by(-sa)?)$/i;
const BAD = /map|logo|diagram|drawing|illustration|svg|plan|poster|ticket|stamp|seal|coat of arms|bus stop sign|timetable|watermark|ai[- ]generated/i;
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
async function api(params) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  for (let i = 0; i < 6; i++) { const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) { const j = await r.json(); if (!j.error) return j; console.log('  Commons 錯誤 ' + JSON.stringify(j.error).slice(0, 200) + '，等一下再試'); } else console.log('  Commons 回應 ' + r.status + '，等一下再試'); await new Promise(z => setTimeout(z, 5000 * (i + 1))); }
  throw new Error('Commons API failed');
}
(async () => {
  const all = {};
  for (const [id, q] of Object.entries(Q).filter(([k]) => !ONLY || ONLY.includes(k))) {
   try {
    const seen = new Map();
    for (const term of q.q) {
      const j = await api({ action: 'query', generator: 'search', gsrsearch: term + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '25', prop: 'imageinfo|categories', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '480', cllimit: '50', clshow: '!hidden' });
      for (const pg of (j.query && j.query.pages) || []) {
        const ii = pg.imageinfo && pg.imageinfo[0]; if (!ii || seen.has(pg.title)) continue;
        const m = ii.extmetadata || {}, lic = strip(m.LicenseShortName && m.LicenseShortName.value), cats = (pg.categories || []).map(c => c.title.replace(/^Category:/, ''));
        const desc = strip(m.ImageDescription && m.ImageDescription.value), text = [pg.title, desc, cats.join(' ')].join(' ');
        const why = [];
        if (!/jpeg|png|webp/.test(ii.mime)) why.push('不是照片格式');
        if (ii.width < (process.env.WIDE || process.env.HOTEL3 ? 640 : 1000)) why.push('解析度不足 ' + ii.width);
        if (!OKLIC.test(lic)) why.push('授權不允許：' + lic);
        if (!q.must.test(text)) why.push('檔名／分類／說明沒有這個地點的名稱');
        if (BAD.test(pg.title + ' ' + cats.join(' '))) why.push('疑似地圖／插圖／標誌');
        const wint = /winter|snow|冬|雪/i.test(text) ? 1 : 0;
        seen.set(pg.title, { title: pg.title, page: ii.descriptionurl, thumb: ii.thumburl, url: ii.url, w: ii.width, h: ii.height, lic, licUrl: strip(m.LicenseUrl && m.LicenseUrl.value), author: strip(m.Artist && m.Artist.value).slice(0, 120), credit: strip(m.Credit && m.Credit.value).slice(0, 120), desc: desc.slice(0, 200), cats: cats.slice(0, 12), winter: wint, ok: !why.length, why });
      }
      await new Promise(z => setTimeout(z, process.env.HOTEL3 ? 6000 : 1500));
    }
    const ok = [...seen.values()].filter(c => c.ok).sort((a, b) => b.winter - a.winter || b.w - a.w).slice(0, process.env.WIDE || process.env.HOTEL3 ? 10 : 6);
    all[id] = { found: seen.size, ok: ok.length, cands: ok, near: [...seen.values()].filter(c => !c.ok && !c.why.includes('檔名／分類／說明沒有這個地點的名稱')).slice(0, 8).map(c => ({ title: c.title, page: c.page, why: c.why })) };
    for (const [k, c] of ok.entries()) {
      for (let i = 0; i < 5 && !c.file; i++) {
        const r = await fetch(c.thumb, { headers: { 'User-Agent': UA } });
        if (r.ok) { const f = `${id}-${k}.jpg`; fs.writeFileSync(path.join(out, f), Buffer.from(await r.arrayBuffer())); c.file = f; }
        else await new Promise(z => setTimeout(z, 4000 * (i + 1)));
      }
      await new Promise(z => setTimeout(z, 1200));
    }
    console.log(`${id}: 搜尋到 ${seen.size} 個檔案，符合條件 ${ok.length} 個`);
   } catch (e) { all[id] = { found: 0, ok: 0, cands: [], error: String(e.message || e) }; console.log(`${id}: 搜尋失敗 ${e.message}`); }
  }
  fs.writeFileSync(path.join(out, 'candidates.json'), JSON.stringify(all, null, 1));
})();
