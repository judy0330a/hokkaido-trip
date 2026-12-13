<script>
  // 「豬豬和山羊在哪裡」：手繪地圖上標出這一天所在的區域（沿用原本網站的地圖和位置）。
  import { DAYS } from '../lib/base.js';
  import Icon from './Icon.svelte';
  let { day } = $props();
  const DA = ['小樽', '小樽', '札幌', '札幌', '札幌', '定山溪', '洞爺湖', '札幌', '新千歲'];
  const MPOS = { 小樽: [83.6, 51.4], 札幌: [175.8, 72.7], 定山溪: [130.3, 81.6], 新千歲: [227, 112.1], 洞爺湖: [57, 140.2] };
  const i = $derived(Math.max(0, DAYS.indexOf(day)));
  const area = $derived(DA[i] || '札幌');
  const p = $derived(MPOS[area]);
</script>

<div class="card mapc">
  <div class="label"><Icon name="map" size={18} /> 豬豬和山羊在哪裡</div>
  <div class="map">
    <img src="./img/map.webp" alt="北海道手繪地圖" width="768" height="512" loading="lazy">
    <span class="pulse" style="left:{(p[0] / 300) * 100}%; top:{(p[1] / 200) * 100}%"></span>
    <span class="who" style="left:{(p[0] / 300) * 100}%; top:{(p[1] / 200) * 100}%">
      <img src="./img/headpig.webp" alt="" width="30"><img src="./img/headgoat.webp" alt="" width="29">
    </span>
  </div>
  <p class="xs muted" style="margin:8px 0 0">第 {i + 1} 天 · <b>{area}</b></p>
</div>

<style>
  .map { position: relative; margin-top: var(--s2); border-radius: 16px; overflow: hidden; border: var(--bw) solid var(--edge); aspect-ratio: 3 / 2; }
  .map > img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .who { position: absolute; transform: translate(-50%, -88%); display: flex; transition: left .8s ease, top .8s ease; animation: bob .9s ease-in-out infinite; }
  .who img { height: 26px; width: auto; filter: drop-shadow(0 2px 0 rgba(0,0,0,.18)); }
  .who img + img { margin-left: -6px; }
  .pulse { position: absolute; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; background: var(--accent); opacity: .35; transition: left .8s ease, top .8s ease; animation: pulse 1.8s ease-in-out infinite; }
  @keyframes pulse { 50% { transform: scale(1.9); opacity: .15; } }
  @keyframes bob { 50% { transform: translate(-50%, -96%); } }
  @media (prefers-reduced-motion: reduce) { .who, .pulse { animation: none; } }
</style>
