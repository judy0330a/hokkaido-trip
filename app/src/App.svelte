<script>
  // 版面沿用原本網站：上方雪景標頭（豬豬山羊在山下跑）＋上排四個分頁；設定從齒輪進去。
  import { ui, sync, setTheme } from './lib/store.svelte.js';
  import Plan from './ui/Plan.svelte';
  import SpotsTab from './ui/SpotsTab.svelte';
  import Ledger from './ui/Ledger.svelte';
  import Lists from './ui/Lists.svelte';
  import More from './ui/More.svelte';
  import Toast from './ui/Toast.svelte';
  import AskDialog from './ui/AskDialog.svelte';
  import Welcome from './ui/Welcome.svelte';
  import Hero from './ui/Hero.svelte';
  import Icon from './ui/Icon.svelte';

  const TABS = [['plan', '行程', 'navplan'], ['spots', '景點', 'navspots'], ['ledger', '記帳', 'navledger'], ['lists', '清單', 'navmemo']];
  const OK = { plan: 1, spots: 1, ledger: 1, lists: 1, more: 1 };
  const ALIAS = { today: 'plan' };
  let tabsEl = $state();
  function go(t) {
    ui.tab = t; history.replaceState(null, '', '#' + t);
    const y = tabsEl ? tabsEl.offsetTop - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--envh')) || 0) : 0;
    if (window.scrollY > y) window.scrollTo({ top: y });
  }
  $effect(() => {
    const f = () => { let h = location.hash.slice(1); h = ALIAS[h] || h; if (OK[h]) ui.tab = h; };
    f(); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f);
  });
  const dark = $derived(ui.theme === 'dark' || (ui.theme === 'auto' && typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches));
</script>

<Hero onsync={() => go('more')} onsettings={() => go(ui.tab === 'more' ? 'plan' : 'more')} ontheme={() => setTheme(dark ? 'light' : 'dark')} {dark} />
{#if ui.syncState === 'offline' || ui.syncState === 'error' || (ui.syncState === 'pending' && sync.pending() > 0 && !ui.online)}
  <div class="banner {ui.syncState}" role="status"><Icon name={ui.syncState === 'error' ? 'warn' : 'offline'} size={18} /> {ui.syncText}</div>
{/if}

<nav class="tabs" aria-label="主要分頁" bind:this={tabsEl}>
  <div class="tabs-in">
    {#each TABS as [k, l, ic]}
      <button aria-current={ui.tab === k ? 'page' : undefined} onclick={() => go(k)} data-tab={k}>
        <img src="./img/{ic}.webp" alt="" width="34" height="34"><span>{l}</span>
      </button>
    {/each}
  </div>
</nav>

<main class="page">
  <Welcome />
  {#if ui.tab === 'plan'}<Plan />
  {:else if ui.tab === 'spots'}<SpotsTab />
  {:else if ui.tab === 'ledger'}<Ledger />
  {:else if ui.tab === 'lists'}<Lists />
  {:else}
    <button class="btn ghost sm backbtn" onclick={() => go('plan')}><Icon name="back" size={18} />回到行程</button>
    <More />
  {/if}
  <footer class="foot xs muted">北海道冬日旅行 · 2026 年 12 月<br>行程內容可依天候與營業時間彈性調整</footer>
</main>
<Toast />
<AskDialog />

<style>
  .banner { max-width: 600px; margin: 8px auto 0; display: flex; align-items: center; justify-content: center; gap: 6px; padding: var(--s2) var(--s4); font-size: var(--f-xs); font-weight: 700; border-radius: 999px; border: var(--bw) solid var(--edge); background: var(--card); }
  .banner.offline { background: var(--mustard); color: var(--on-hi); }
  .banner.error { background: var(--accent); color: var(--on-accent); }
  .tabs { position: sticky; top: var(--envh, 0px); z-index: 30; background: color-mix(in srgb, var(--paper) 94%, transparent); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); padding: 2px var(--s4) 0; }
  .tabs-in { max-width: 640px; margin: 0 auto; display: flex; border-bottom: var(--bw) solid var(--edge); }
  .tabs button { flex: 1; min-height: 64px; border: 0; background: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0; font-size: var(--f-s); font-weight: 700; color: var(--muted); position: relative; padding: 4px 0 6px; }
  .tabs img { width: 34px; height: 34px; object-fit: contain; opacity: .7; filter: saturate(.6); transition: transform .18s; }
  .tabs button[aria-current='page'] { color: var(--ink); }
  .tabs button[aria-current='page'] img { opacity: 1; filter: none; transform: translateY(-1px) scale(1.1) rotate(-4deg); }
  .tabs button[aria-current='page']::after { content: ""; position: absolute; left: 14%; right: 14%; bottom: -2px; height: 4px; border-radius: 4px; background: var(--accent); }
  .backbtn { margin-bottom: var(--s2); padding-left: 4px; }
  .foot { margin-top: var(--s8); padding-top: var(--s4); border-top: 1.5px dashed var(--line); line-height: 2; }
</style>
