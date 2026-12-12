<script>
  import { ui, app, sync } from './lib/store.svelte.js';
  import Today from './ui/Today.svelte';
  import Plan from './ui/Plan.svelte';
  import Ledger from './ui/Ledger.svelte';
  import Lists from './ui/Lists.svelte';
  import More from './ui/More.svelte';
  import Toast from './ui/Toast.svelte';
  import AskDialog from './ui/AskDialog.svelte';
  import Welcome from './ui/Welcome.svelte';
  import Landscape from './ui/Landscape.svelte';

  const TABS = [
    ['today', '今天', 'headpig'], ['plan', '行程', 'navplan'], ['ledger', '記帳', 'navledger'], ['lists', '清單', 'navmemo'], ['more', '更多', ''],
  ];
  const TITLES = { today: '今天', plan: '行程', ledger: '記帳', lists: '清單', more: '更多' };
  function go(t) { ui.tab = t; window.scrollTo({ top: 0 }); history.replaceState(null, '', '#' + t); }
  $effect(() => { const f = () => { const h = location.hash.slice(1); if (TITLES[h]) ui.tab = h; }; f(); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); });
  const pill = $derived({ ok: '☁️ 已同步', pending: '⏳ 上傳中', offline: '📴 離線', error: '⚠️ 同步失敗', off: '📱 本機' }[ui.syncState] || '');
</script>

<header class="top">
  <div class="top-in">
    <Landscape />
    <div class="brand"><span class="kick">冬日北海道 2026</span><h1 class="l">{TITLES[ui.tab]}</h1></div>
    <button class="pill {ui.syncState}" onclick={() => go('more')} aria-label="同步狀態：{ui.syncText}">{pill}</button>
  </div>
  {#if ui.syncState === 'offline' || ui.syncState === 'error' || (ui.syncState === 'pending' && sync.pending() > 0 && !ui.online)}
    <div class="banner {ui.syncState}" role="status">{ui.syncText}</div>
  {/if}
</header>

<main class="page">
  <Welcome />
  {#if ui.tab === 'today'}<Today />
  {:else if ui.tab === 'plan'}<Plan />
  {:else if ui.tab === 'ledger'}<Ledger />
  {:else if ui.tab === 'lists'}<Lists />
  {:else}<More />{/if}
</main>

<nav class="tabs" aria-label="主要分頁">
  {#each TABS as [k, l, ic]}
    <button aria-current={ui.tab === k ? 'page' : undefined} onclick={() => go(k)} data-tab={k}>
      {#if ic}<img src="./img/{ic}.webp" alt="" width="30" height="30">{:else}<span class="dots" aria-hidden="true">•••</span>{/if}
      <span>{l}</span>
    </button>
  {/each}
</nav>
<Toast />
<AskDialog />

<style>
  .top { position: sticky; top: var(--envh, 0px); z-index: 30; padding: 0 var(--s2); }
  .top-in {
    position: relative; isolation: isolate; overflow: hidden; max-width: 640px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between;
    padding: calc(var(--s3) + env(safe-area-inset-top)) var(--s4) var(--s5); min-height: 84px;
    border: var(--bw) solid var(--edge); border-top: 0; border-radius: 0 0 28px 28px; box-shadow: var(--sticker); color: var(--hero-ink);
  }
  .brand { display: flex; flex-direction: column; line-height: 1.15; }
  .kick { font-size: 12px; font-weight: 800; letter-spacing: .08em; opacity: .85; }
  .brand h1 { font-size: 26px; text-shadow: 2px 2px 0 color-mix(in srgb, var(--sky2) 70%, transparent); }
  .pill { min-height: 40px; border-radius: 999px; border: var(--bw) solid var(--edge); background: var(--card); color: var(--ink); box-shadow: var(--sticker-s); font-size: var(--f-xs); font-weight: 800; padding: 0 var(--s3); }
  .pill.ok { color: var(--green); }
  .pill.error { color: var(--accent); }
  .pill.offline { background: var(--mustard); color: var(--on-hi); }
  .banner { max-width: 600px; margin: 6px auto 0; border: var(--bw) solid var(--edge); border-radius: 999px; background: var(--card); padding: var(--s2) var(--s4); font-size: var(--f-xs); font-weight: 700; }
  .banner.offline { background: var(--mustard); color: var(--on-hi); }
  .banner.error { background: var(--accent); color: var(--on-accent); }
  .tabs {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; display: flex; justify-content: center; gap: 4px;
    background: var(--card); border-top: var(--bw) solid var(--edge); padding: 6px 6px calc(6px + env(safe-area-inset-bottom));
  }
  .tabs button { flex: 1; max-width: 120px; min-height: 60px; border: var(--bw) solid transparent; background: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: var(--f-xs); font-weight: 800; color: var(--muted); border-radius: 18px; }
  .tabs img { width: 30px; height: 30px; object-fit: contain; opacity: .75; filter: saturate(.7); transition: transform .15s; }
  .tabs button[aria-current='page'] { color: var(--on-hi); background: var(--mustard); border-color: var(--edge); box-shadow: var(--sticker-s); }
  .tabs button[aria-current='page'] img { opacity: 1; filter: none; transform: scale(1.12) rotate(-4deg); }
  .dots { height: 30px; display: flex; align-items: center; font-weight: 900; letter-spacing: 1px; }
</style>
