/* 日本時間、日出日落（手機離線也能算，不需要網路） */
import { NODES } from './base.js';

export function jpNow(now = new Date()) {
  try {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const g = t => p.find(x => x.type === t).value;
    return { date: `${g('year')}-${g('month')}-${g('day')}`, min: +g('hour') * 60 + +g('minute') };
  } catch (_) {
    const d = new Date(now.getTime() + 9 * 3600e3);
    return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
}

/** sunrise / sunset in Japan time (minutes after midnight), NOAA approximation, accurate to ~1–2 minutes */
export function sunTimes(dateISO, lat, lon) {
  const rad = Math.PI / 180;
  const d = new Date(dateISO + 'T12:00:00Z');
  const n = Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const g = 2 * Math.PI / 365 * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosH = (Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl))) - Math.tan(lat * rad) * Math.tan(decl);
  if (cosH > 1 || cosH < -1) return null;
  const ha = Math.acos(cosH) / rad;
  const noon = 720 - 4 * lon - eq; // UTC minutes
  return { rise: Math.round(noon - 4 * ha + 540), set: Math.round(noon + 4 * ha + 540) };
}
export const sunFor = (dateISO, area) => { const c = NODES[area] || NODES['札幌']; return sunTimes(dateISO, c[0], c[1]); };
export const hm = m => m == null ? '' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export function until(mins) {
  if (mins <= 0) return '現在';
  if (mins < 60) return `${mins} 分鐘後`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h} 小時 ${m} 分後` : `${h} 小時後`;
}
