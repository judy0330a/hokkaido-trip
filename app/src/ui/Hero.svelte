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
    position: relative; isolation: isolate; overflow: hidden; max-width: 640px; margin: 0 auto; height: calc(180px + env(safe-area-inset-top));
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
  /* 雪景上的雪花慢慢飄下（兩層、速度不同） */
  .hero-in::before, .hero-in::after { content: ""; position: absolute; inset: -120px 0 0; pointer-events: none; z-index: 0; background-size: 120px 120px; }
  .hero-in::before { background-image: radial-gradient(circle at 14px 18px, #fff 0 2px, #fff0 2.8px), radial-gradient(circle at 52px 62px, #fff 0 1.6px, #fff0 2.4px), radial-gradient(circle at 96px 30px, #fff 0 2px, #fff0 2.8px), radial-gradient(circle at 30px 100px, #fff 0 1.6px, #fff0 2.4px); animation: snowA 11s linear infinite; opacity: .85; }
  .hero-in::after { background-image: radial-gradient(circle at 70px 10px, #fff 0 1.4px, #fff0 2px), radial-gradient(circle at 20px 70px, #fff 0 1.2px, #fff0 1.8px), radial-gradient(circle at 108px 96px, #fff 0 1.4px, #fff0 2px); background-size: 130px 130px; animation: snowB 16s linear infinite; opacity: .7; }
  @keyframes snowA { to { transform: translate3d(10px, 120px, 0); } }
  @keyframes snowB { to { transform: translate3d(-10px, 130px, 0); } }
  .acts, .title { position: relative; z-index: 2; }
  .run { position: absolute; left: 0; right: 0; bottom: 6px; height: 56px; pointer-events: none; z-index: 1; }
  /* 跑到兩邊時淡入淡出，不會被圓角切到 */
  .runner { position: absolute; bottom: 0; left: 0; animation: across 15s linear infinite; }
  .strip { display: block; width: 127px; height: 56px; overflow: hidden; position: relative; }
  .strip img { position: absolute; left: 0; top: 0; height: 100%; width: 800%; max-width: none; animation: spr .8s steps(8) infinite; }
  @keyframes across { 0% { transform: translateX(8px); opacity: 0; } 7% { opacity: 1; } 90% { opacity: 1; } 100% { transform: translateX(calc(min(100vw, 640px) - 160px)); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .runner { animation: none; left: 50%; } .strip img { animation: none; } .hero-in::before, .hero-in::after { animation: none; } }
</style>
