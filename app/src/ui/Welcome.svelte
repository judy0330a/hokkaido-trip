<script>
  // first visit: this phone may already have data or a sync room in the original version (same website)
  import { app, sync, act, ask, toast } from '../lib/store.svelte.js';
  import { readOldLocal, recsFromOld } from '../lib/legacy.js';
  import { readInvite } from '../lib/files.js';
  let dismissed = $state(localStorage.getItem('hk3-welcome') === 'done');
  const old = readOldLocal(localStorage);
  const joined = $derived(!!sync.S.shadow.room);
  const show = $derived(!dismissed && !joined && old && (old.sync || old.size > 0));
  function done() { dismissed = true; localStorage.setItem('hk3-welcome', 'done'); }
  async function joinOld() {
    const r = await sync.start(old.sync.url, old.sync.code);
    if (r.ok) { toast('已加入同一個同步房間'); done(); } else toast(r.msg);
  }
  async function importOld() {
    const a = await ask('匯入舊版資料', `<p>把這支手機舊版網站裡的資料（${old.size} 筆）複製到新版。</p><p class="muted">舊版的資料不會被改動。</p>`, [['ok', '匯入', 1], ['no', '取消']]);
    if (a !== 'ok') return;
    localStorage.setItem('hk3-preimport-old-' + Date.now(), JSON.stringify(app.R));
    act.replaceAll(recsFromOld(old.M, old.favorites, old.done)); toast('已匯入舊版資料'); done();
  }
  // invite link (#sync=...) — same format as the original version
  const inv = readInvite();
  if (inv) setTimeout(async () => {
    const a = await ask('邀請連結', '<p>要加入這個同步房間嗎？</p><p class="muted">這支手機目前的資料會先備份在手機裡。</p>', [['ok', '加入', 1], ['no', '不要']]);
    if (a !== 'ok') return;
    const r = await sync.start(inv.u, inv.c); toast(r.ok ? '已加入同步' : r.msg); if (r.ok) done();
  }, 50);
</script>
{#if show}
  <div class="card hero welcome" data-testid="welcome">
    <div class="row"><img src="./img/headpig.webp" alt="" width="44"><img src="./img/headgoat.webp" alt="" width="44"><b class="m grow">歡迎使用新版！</b></div>
    {#if old.sync}
      <p class="s">這支手機在原本的網站有開同步。加入<b>同一個同步房間</b>，新舊版的資料就會一樣，可以同時使用。</p>
      <button class="btn pri block" onclick={joinOld} data-testid="join-old">加入同一個同步房間</button>
    {:else}
      <p class="s">這支手機在原本的網站有資料（{old.size} 筆）。要複製到新版嗎？</p>
      <button class="btn pri block" onclick={importOld}>匯入舊版資料</button>
    {/if}
    <button class="btn ghost block" onclick={done}>先不要</button>
  </div>
{/if}
<style>.welcome { margin-bottom: var(--s4); } .welcome p { margin: var(--s2) 0 var(--s3); } .welcome .btn + .btn { margin-top: var(--s2); }</style>
