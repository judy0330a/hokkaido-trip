<script>
  import Icon from './Icon.svelte';
  import { app, ui, sync, act, ask, toast, setTheme, setPalette } from '../lib/store.svelte.js';
  import { PALETTES } from '../lib/palettes.js';
  import * as Mo from '../lib/model.js';
  import { recsFromBackup } from '../lib/legacy.js';
  import { download, today, pickFile, copy, inviteLink } from '../lib/files.js';
  import ImportPreview from './ImportPreview.svelte';
  import Sheet from './Sheet.svelte';

  const env = window.HK_ENV;
  let url = $state(sync.S.cfg.url || (env && env.dbUrl) || ''), code = $state(sync.S.cfg.code || ''), busy = $state(false), msg = $state('');
  const joined = $derived(ui.syncState && !!sync.S.shadow.room);
  const N = $derived(Mo.names(app.R));
  let n0 = $state(''), n1 = $state(''), rateV = $state('');
  $effect(() => { n0 = N[0]; n1 = N[1]; rateV = String(Mo.rate(app.R)); });
  let preview = $state(null), logOpen = $state(false);

  async function start() {
    busy = true; msg = '';
    const r = await sync.start(url, code);
    busy = false; msg = r.ok ? '' : r.msg; if (r.ok) toast('已開啟同步');
  }
  function stop() { sync.stop(); toast('已暫停同步（資料仍保留在這支手機）'); }
  async function leave() {
    const a = await ask('離開同步房間？', '<p>這支手機會保留目前看到的資料，之後的修改不會再同步。</p>', [['ok', '離開', 1], ['no', '取消']]);
    if (a === 'ok') { sync.leave(); toast('已離開同步房間'); }
  }
  async function shareInvite() {
    const l = inviteLink(sync.S.cfg.url, sync.S.cfg.code);
    if (navigator.share) { try { await navigator.share({ title: '北海道旅行手冊', url: l }); return; } catch (_) {} }
    toast((await copy(l)) ? '已複製邀請連結，傳給對方打開就能加入' : '複製失敗');
  }
  function backup() {
    const o = { app: 'hokkaido-next', v: 1, t: new Date().toISOString(), recs: app.R };
    download(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }), `北海道旅行備份_${today()}.json`);
    localStorage.setItem('hk3-lastbackup', new Date().toISOString());
    toast('已下載備份');
  }
  async function restore() {
    const f = await pickFile('.json,application/json'); if (!f) return;
    let R; try { R = recsFromBackup(JSON.parse(await f.text())); } catch (e) { toast('備份檔格式不對'); return; }
    const cur = app.R; let add = 0, chg = 0, del = 0;
    for (const k in R) { if (!(k in cur)) add++; else if (R[k] !== cur[k]) chg++; } for (const k in cur) if (!(k in R)) del++;
    const a = await ask('還原備份', `<p>${f.name.replace(/[<>&]/g, '')}</p><p>會新增 <b>${add}</b> 筆、修改 <b>${chg}</b> 筆、刪除 <b>${del}</b> 筆。${joined ? '<br>這些變更會同步到另一支手機。' : ''}</p><p class="muted">還原前會先把目前的資料存一份在手機裡。</p>`, [['ok', '還原', 1], ['no', '取消']]);
    if (a !== 'ok') return;
    localStorage.setItem('hk3-prerestore', JSON.stringify({ t: new Date().toISOString(), recs: cur }));
    act.replaceAll(R); toast('已還原備份');
  }
  async function exportX(tpl) {
    const X = await import('../lib/excel.js');
    const blob = await X.buildXlsx(tpl ? X.templateRows(app.R) : X.exportRows(app.R));
    download(blob, tpl ? '北海道旅行範本.xlsx' : `北海道旅行資料_${today()}.xlsx`);
    toast(tpl ? '已下載範本' : '已匯出 Excel：改好後用「上傳 Excel」匯回');
  }
  async function importX() {
    const f = await pickFile('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); if (!f) return;
    try {
      const X = await import('../lib/excel.js');
      const book = await X.readXlsx(new Uint8Array(await f.arrayBuffer()));
      preview = { name: f.name, P: X.plan(book, app.R) };
    } catch (e) { toast('無法讀取這個檔案：' + ((e && e.message) || e)); }
  }
  const lastBk = localStorage.getItem('hk3-lastbackup');
  const WHY = { 'delete-wins': '刪除優先（對方同時修改）', 'deleted-by-other': '對方已刪除，你的修改未套用', 'same-field': '同一欄位同時修改' };
</script>

<section class="stack">
  <div class="sec" style="margin-top:0"><h2><Icon name="cloud" size={20} /> 同步</h2><span class="xs muted">{ui.syncText}</span></div>
  <div class="card">
    {#if env && env.label}<p class="xs tag accent" style="margin:0 0 8px"><Icon name="flask" size={16} /> {env.label}：只能連{env.label}專用的資料庫</p>{/if}
    {#if joined}
      <p class="s" style="margin:0">房間：<b>{sync.S.cfg.code}</b></p>
      <p class="xs muted" style="margin:4px 0 12px">待上傳 {sync.pending()} 筆 · 這支手機 {sync.S.dev}</p>
      <div class="row wrap">
        {#if sync.S.on}<button class="btn" onclick={stop}>暫停同步</button>{:else}<button class="btn pri" onclick={start} disabled={busy}>繼續同步</button>{/if}
        <button class="btn" onclick={shareInvite}><Icon name="mail" size={20} />邀請連結</button>
        <button class="btn ghost danger" onclick={leave}>離開房間</button>
      </div>
    {:else}
      <p class="s" style="margin-top:0">兩支手機填<b>同一個</b>資料庫網址和暗號，資料就會同步。和原本的網站用同一個房間也可以。</p>
      <label class="field"><span>資料庫網址</span><input bind:value={url} inputmode="url" autocapitalize="off" placeholder="https://….firebasedatabase.app" data-f="url"></label>
      <label class="field"><span>同步暗號（至少 10 個字）</span><input bind:value={code} autocapitalize="off" autocomplete="off" placeholder="例如 hokkaido2026-ab12" data-f="code"></label>
      <button class="btn pri block" style="margin-top:12px" onclick={start} disabled={busy} data-testid="sync-start">{busy ? '連線中…' : '開啟同步'}</button>
    {/if}
    {#if msg}<p class="xs" style="color:var(--accent);font-weight:700">{msg}</p>{/if}
    <button class="btn ghost sm" style="margin-top:8px" onclick={() => (logOpen = true)}>同步紀錄（衝突 {app.conflicts} 筆）</button>
  </div>

  <div class="sec"><h2><Icon name="box" size={20} /> 資料</h2><span class="xs muted">{lastBk ? '上次備份 ' + new Date(lastBk).toLocaleDateString('zh-TW') : '還沒備份過'}</span></div>
  <div class="card grid2">
    <button class="btn" onclick={backup}>⬇️ 下載備份</button>
    <button class="btn" onclick={restore}>↩️ 還原備份</button>
    <button class="btn" onclick={() => exportX(false)} data-testid="xlsx-export"><Icon name="sheet" size={20} />匯出 Excel</button>
    <button class="btn" onclick={importX} data-testid="xlsx-import"><Icon name="upload" size={20} />上傳 Excel</button>
    <button class="btn ghost sm full" onclick={() => exportX(true)}>下載空白範本</button>
  </div>
  <p class="xs muted">備份檔和 Excel 都可以在新舊版之間互相使用。</p>

  <div class="sec"><h2><Icon name="gear" size={20} /> 設定</h2></div>
  <div class="card">
    <div class="two">
      <label class="field"><span>名字 1</span><input bind:value={n0} onchange={() => act.setNames(n0, n1)}></label>
      <label class="field"><span>名字 2</span><input bind:value={n1} onchange={() => act.setNames(n0, n1)}></label>
    </div>
    <label class="field"><span>匯率（¥1 ＝ NT$）</span><input type="number" step="0.001" inputmode="decimal" bind:value={rateV} onchange={() => act.setRate(rateV)}></label>
    <span class="field"><span>深淺</span></span>
    <div class="seg">
      {#each [['auto', '跟手機'], ['light', '淺色'], ['dark', '深色']] as [k, l]}<button aria-pressed={ui.theme === k} onclick={() => setTheme(k)}>{l}</button>{/each}
    </div>
  </div>

  <div class="sec"><h2><Icon name="palette" size={20} /> 配色</h2><span class="xs muted">只改這支手機</span></div>
  <div class="pals">
    {#each PALETTES as p}
      <button class="pal" aria-pressed={ui.palette === p.k} onclick={() => setPalette(p.k)} data-pal={p.k}>
        <span class="sw" aria-hidden="true">{#each p.sw as c}<i style="background:{c}"></i>{/each}</span>
        <b>{p.name}</b><span class="xs muted">{p.desc}</span>
      </button>
    {/each}
  </div>

  <div class="card flat xs muted">
    新版 {__APP_VERSION__} · 同步格式 v2（和原本網站相同）<br>
    <a href="../">回到原本的網站 ›</a>
  </div>
</section>

<ImportPreview bind:preview />
<Sheet bind:open={logOpen} title="同步紀錄">
  {#if sync.S.cf.length}
    <ul class="log">
      {#each sync.S.cf.slice(-30).reverse() as c (c.id)}
        <li><b class="xs">{new Date(c.t).toLocaleString('zh-TW', { hour12: false })}</b> · {WHY[c.why] || c.why}{c.fields ? '：' + c.fields.join('、') : ''}<br><span class="xs muted">{c.k}</span></li>
      {/each}
    </ul>
  {:else}<p class="muted">沒有衝突紀錄。</p>{/if}
</Sheet>

<style>
  .wrap { flex-wrap: wrap; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s2); }
  .full { grid-column: 1 / -1; }
  .pals { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s3); }
  .pal { text-align: left; display: flex; flex-direction: column; gap: 4px; padding: var(--s3); border-radius: 18px; border: var(--bw) solid var(--edge); background: var(--card); box-shadow: var(--sticker-s); }
  .pal[aria-pressed='true'] { background: var(--mustard); color: var(--on-hi); box-shadow: var(--sticker); }
  .pal[aria-pressed='true'] .muted { color: var(--on-hi); opacity: .8; }
  .sw { display: flex; height: 26px; border-radius: 999px; overflow: hidden; border: 1.5px solid var(--edge); margin-bottom: 4px; }
  .sw i { flex: 1; }
  .log { padding-left: 18px; } .log li { margin: 8px 0; }
</style>
