/* 原始行程資料（和舊版相同的 72 個項目、4 間住宿；v18 起由 index.html 產生，見 docs/17-v18-release.md），以及導航網址的產生方式 */
import B from './base-data.json';

export const BASE = B.base;              // [{id:'0'|'x0', name, area, type, date, tm, tr, note, cost}]
export const BASE_BY_ID = Object.fromEntries(BASE.map(p => [p.id, p]));
export const STAYS = B.stays;
export const DAYS = B.days;
export const DAYLABEL = B.daylabel;
export const FLIGHT_NOTES = B.flightNotes;
export const DEFCATS = B.defcats;
export const PKT = B.pkt;
export const NODES = B.nodes;
export const BUILTIN_TYPES = ['景點', '美食', '購物', '其他'];
export const ROUTE = ['小樽', '札幌', '洞爺湖'];
export const stayExpId = i => '17000000000' + String(i).padStart(3, '0');

/* ---- 導航：沿用舊版規則（同一個地點會開同一個 Google 地圖目的地） ---- */
const navQ = p => { let n = p.name.replace(/^[^\p{L}\p{N}]+/u, ''); if (n.includes('：')) n = n.split('：').pop(); n = n.split('／')[0].replace(/（.*?）/g, '').replace(/一日遊$/, '').trim(); return n + ' ' + (p.area || '') + ' 北海道'; };
const NQ = [[/二條市場/, '二条市場'], [/睡飽/, 'ヴィアインプライム札幌大通'], [/初戀踩點/, '札幌市天文台'], [/ノルベサ/, 'ノルベサ 観覧車 nORIA'], [/午餐：Aeon/, 'イオンモール札幌発寒'], [/Aeon 発寒/, 'イオンモール札幌発寒'], [/AOAO/, 'AOAO SAPPORO'], [/ファクトリー/, 'サッポロファクトリー'], [/めいどりーみん/, 'めいどりーみん 札幌狸小路店'], [/GiGO/, 'GiGOすすきの'], [/ラウンドワン/, 'ラウンドワン 札幌すすきの店'], [/白色燈飾/, '大通公園'], [/JINS/, 'JINS 札幌ステラプレイス店'], [/札幌站補買/, '札幌ステラプレイス'], [/運河/, '小樽運河'], [/天狗山/, '小樽天狗山ロープウェイ'], [/三角市場/, '小樽三角市場'], [/滝波/, '滝波食堂 小樽'], [/六花亭神宮/, '六花亭 神宮茶屋店'], [/六花亭|北菓樓/, '北菓楼 小樽本館'], [/堺町/, '堺町通り 小樽'], [/音樂盒/, '小樽オルゴール堂'], [/Yabuhan/i, '小樽 藪半'], [/渡海家/, '渡海家 小樽'], [/北海道大學/, '北海道大学'], [/大丸/, '札幌大丸'], [/T38/, 'JRタワー展望室 T38'], [/鳥貴族/, '鳥貴族 札幌駅前店'], [/旭山/, '旭山動物園'], [/湯咖哩/, '札幌 スープカレー'], [/場外市場/, '札幌場外市場'], [/北海道神宮/, '北海道神宮'], [/狸小路/, '狸小路商店街'], [/時計台|紅磚/, '札幌市時計台'], [/聖誕市集/, '大通公園 札幌 クリスマス市'], [/壽喜燒/, '札幌 すき焼き 禅'], [/定山源泉/, '定山源泉公園'], [/豐平峽/, '豊平峡温泉'], [/花丸|Toriton/, '根室花まる JRタワーステラプレイス店'], [/藻岩山/, '藻岩山ロープウェイ'], [/TOYA|乃之風|乃の風/, '乃の風リゾート'], [/うなぎ|鰻/, 'うなぎ 二葉 札幌'], [/札幌站百貨/, '札幌ステラプレイス'], [/SOLARIA/i, 'ソラリア西鉄ホテル札幌'], [/一幻|きくよ/, 'えびそば一幻 新千歳空港店'], [/GRIDS|頂樓|露天/i, 'GRIDS PREMIUM HOTEL OTARU'], [/VIA INN|ヴィアイン/i, 'ヴィアインプライム札幌大通']];
const nqOf = n => { const r = NQ.find(x => x[0].test(n)); return r && r[1]; };
const NAVNO = /^(早餐|午餐|晚餐|宵夜|超商|便利商店)(?!：)|未排|回飯店|退房|入住|寄放|報到|托運|安檢|起飛|集合|出發|取車|還車|自由活動|休息|整理行李/;

/* 新版：交通類也能導航。原始行程的交通項目各自有一個目的地（車站、機場、飯店）。 */
export const TRANSPORT_DEST = {
  x0: '新千歳空港駅', x1: '小樽駅', x2: 'GRIDS PREMIUM HOTEL OTARU', x4: '小樽天狗山ロープウェイ', x5: '小樽駅',
  x8: '札幌駅', x9: 'ヴィアインプライム札幌大通', x10: 'ヴィアインプライム札幌大通',
  x11: 'さっぽろテレビ塔', x12: 'ヴィアインプライム札幌大通', x14: '大通駅',
  x16: 'ヴィアインプライム札幌大通', x18: 'すすきの駅',
  x22: '札幌駅 北口', x23: '札幌駅 北口', x25: 'ソラリア西鉄ホテル札幌',
  x27: '新千歳空港', x28: '新千歳空港 国際線ターミナル',
  x20: '狸小路商店街', x39: '札幌駅 北口', x36: 'ヴィアインプライム札幌大通', x37: '藻岩山ロープウェイ', x38: '狸小路商店街',
};
const mapsDir = q => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q);

/** navigation link for an itinerary item, or '' when it has nowhere to go */
export function navOf(p) {
  if (!p || !p.name) return '';
  const m = String(p.map || '').trim();
  if (/^https?:\/\//i.test(m)) return m;
  if (m) return mapsDir(/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(m) ? m.replace(/\s+/g, '') : m);
  if (p.type === '交通') return TRANSPORT_DEST[p.id] ? mapsDir(TRANSPORT_DEST[p.id]) : '';
  const n = String(p.name).replace(/^[^\p{L}\p{N}]+/u, '').trim();
  if (!n || NAVNO.test(n)) return '';
  return mapsDir((String(p.id)[0] !== 'n' && nqOf(p.name)) || navQ(p));
}
export const stayNav = s => {
  const m = String(s.map || s.addr || '').trim();
  if (/^https?:\/\//i.test(m)) return m;
  return mapsDir(m || nqOf(s.name) || s.name);
};
/** name without leading emoji, for copying */
export const plainName = n => String(n || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
