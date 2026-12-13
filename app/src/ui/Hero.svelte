<script>
  // 上方標頭：雪景＋豬豬山羊在山下的雪地上跑（沿用原本網站的角色動畫）。
  import { ui } from '../lib/store.svelte.js';
  import Landscape from './Landscape.svelte';
  import Icon from './Icon.svelte';
  let { onsync, onsettings, ontheme, dark = false } = $props();
  const pill = $derived({ ok: ['cloud', '已同步'], pending: ['sync', '上傳中'], offline: ['offline', '離線'], error: ['warn', '同步失敗'], off: ['phone', '本機'] }[ui.syncState] || ['phone', '']);
</script>

<header class="hero">
  <div class="hero-in">
    <Landscape />
    <div class="acts">
      <button class="hb pill {ui.syncState}" onclick={onsync} aria-label="同步狀態：{ui.syncText}"><Icon name={pill[0]} size={18} />{pill[1]}</button>
      <button class="hb" onclick={onsettings} data-tab="more" aria-label="設定" aria-pressed={ui.tab === 'more'}><Icon name="gear" size={20} /></button>
      <button class="hb" onclick={ontheme} aria-label={dark ? '切換成淺色' : '切換成深色'}><Icon name={dark ? 'sun' : 'moon'} size={20} /></button>
    </div>
    <div class="title">
      <span class="kick">WINTER JOURNAL · 2026</span>
      <h1>冬日北海道</h1>
    </div>
    <div class="run" aria-hidden="true">
      <span class="runner"><span class="strip"><img src="./img/hurry.webp" alt="" draggable="false"></span></span>
    </div>
  </div>
</header>

<style>
  .hero { padding: 0 var(--s2); }
  .hero-in {
    position: relative; isolation: isolate; overflow: hidden; max-width: 640px; margin: 0 auto; height: calc(168px + env(safe-area-inset-top));
    border: var(--bw) solid var(--edge); border-top: 0; border-radius: 0 0 30px 30px; box-shadow: var(--sticker); color: var(--hero-ink);
    padding: calc(var(--s3) + env(safe-area-inset-top)) var(--s4) 0;
  }
  .acts { display: flex; gap: var(--s2); }
  .hb { min-width: 44px; height: 44px; border-radius: 999px; border: var(--bw) solid var(--edge); background: color-mix(in srgb, var(--card) 92%, transparent); color: var(--ink); box-shadow: var(--sticker-s); display: inline-flex; align-items: center; justify-content: center; gap: 4px; padding: 0 10px; font-size: var(--f-xs); font-weight: 700; }
  .hb:active { transform: translateY(1px); }
  .pill.ok { color: var(--green); }
  .pill.error { color: var(--accent); }
  .pill.offline { background: var(--mustard); color: var(--on-hi); }
  .title { margin-top: var(--s2); line-height: 1.1; }
  .kick { font-size: 11px; letter-spacing: .14em; font-weight: 700; opacity: .8; }
  h1 { font-size: 32px; font-weight: 400; letter-spacing: .04em; text-shadow: 0 2px 0 color-mix(in srgb, var(--snow) 70%, transparent); }
  /* 豬豬山羊：雪地上由左往右跑，跑出去再從左邊回來 */
  .run { position: absolute; left: 0; right: 0; bottom: 4px; height: 50px; pointer-events: none; }
  .runner { position: absolute; bottom: 0; left: 0; animation: across 16s linear infinite; }
  .strip { display: block; width: 113px; height: 50px; overflow: hidden; position: relative; }
  .strip img { position: absolute; left: 0; top: 0; height: 50px; width: auto; animation: spr .8s steps(8) infinite; }
  @keyframes across { from { transform: translateX(-120px); } to { transform: translateX(min(100vw, 660px)); } }
  @media (prefers-reduced-motion: reduce) { .runner { animation: none; left: 55%; } .strip img { animation: none; } }
</style>
