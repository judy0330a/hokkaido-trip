// 配色清單（實際顏色在 app.css）。底色都是暖米白紙張，每組只換主色／點綴／標頭天空。
// sw = 色票預覽：紙張、主色、點綴、天空、字。
export const PALETTES = [
  { k: 'snow', name: '雪天', desc: '藍天雪景＋珊瑚粉，柔和不加粗框', sw: ['#fbf4ee', '#e47b71', '#fad0c0', '#7aa6dc', '#3b4252'] },
  { k: 'hearth', name: '暖爐', desc: '陶土紅＋蜂蜜黃，像窩在暖爐旁', sw: ['#f7f0e4', '#c65d3b', '#f0c46e', '#ecc9a8', '#3a2e28'] },
  { k: 'cedar', name: '雪松', desc: '深松綠＋琥珀，安靜的森林', sw: ['#f5f0e5', '#3f6b5a', '#edc36a', '#cbd9cf', '#33302a'] },
  { k: 'berry', name: '草莓牛奶', desc: '豬豬的粉紅加深一點，甜但不膩', sw: ['#f8efe8', '#b9536a', '#f3c06b', '#f0cfc8', '#3d2c2c'] },
  { k: 'otaru', name: '小樽夜燈', desc: '靛藍夜空＋瓦斯燈的橘光', sw: ['#f5efe4', '#34507a', '#e9a75a', '#3b4f70', '#2f2d33'] },
  { k: 'classic', name: '原本的顏色', desc: '和舊版一樣', sw: ['#f4ecdc', '#d85d3d', '#f4c765', '#8fb3c9', '#2d302b'] },
];
export const DEFAULT_PALETTE = 'snow';
