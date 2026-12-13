<script>
  import Icon from './Icon.svelte';
  import { app, act, toast } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { stayNav } from '../lib/base.js';
  import Sheet from './Sheet.svelte';
  const list = $derived(Mo.stays(app.R));
  const total = $derived(list.reduce((a, s) => a + (Number(s.price) || 0), 0));
  let open = $state(false), i = $state(0), f = $state({}), err = $state('');
  const toMD = d => { const [, m, x] = d.split('-'); return `${+m}/${+x}`; };
  function edit(s) { const [a, b] = Mo.stayRange(s); i = s.i; f = { name: s.name, a, b, price: s.price ?? '', meal: s.meal || '', map: s.map || s.addr || '' }; err = ''; open = true; }
  function save() {
    if (!String(f.name).trim()) { err = '請填飯店名稱'; return; }
    if (!f.a || !f.b || f.b <= f.a) { err = '退房日要晚於入住日'; return; }
    const n = Math.round((new Date(f.b) - new Date(f.a)) / 864e5);
    const cur = list[i], o = {};
    const put = (k, v) => { if (String(v ?? '') !== String(cur[k] ?? '')) o[k] = v; };
    put('name', String(f.name).trim()); put('dates', toMD(f.a) + '—' + toMD(f.b)); put('nights', n + ' 晚'); put('meal', f.meal);
    const m = String(f.map).trim(); if (m !== String(cur.map || cur.addr || '')) { if (/^https?:\/\//i.test(m)) o.map = m; else { o.addr = m; o.map = ''; } }
    if (f.price !== '' && Number(f.price) !== Number(cur.price)) o.price = Math.max(0, Number(f.price));
    if (Object.keys(o).length) act.saveStay(i, o);
    open = false; toast('已儲存');
  }
</script>
<div class="stack" style="margin-top:12px">
  {#each list as s (s.i)}
    <div class="card">
      <div class="row"><span class="label grow">STAY 0{s.i + 1} · {s.dates} · {s.nights}</span><b class="num">NT${(Number(s.price) || 0).toLocaleString()}</b></div>
      <h3 class="m" style="margin:4px 0">{s.name}</h3>
      <div class="row xs muted"><span class="tag">{s.area}</span><span>{s.meal}</span></div>
      <div class="row" style="margin-top:12px">
        <a class="btn sm pri" href={stayNav(s)} target="_blank" rel="noopener"><Icon name="pin" size={18} />導航</a>
        <button class="btn sm" onclick={() => edit(s)}><Icon name="pencil" size={18} />編輯</button>
      </div>
    </div>
  {/each}
  <div class="card flat row"><span class="grow">{list.length} 間住宿</span><b class="num">合計 NT${total.toLocaleString()}</b></div>
  <p class="xs muted">修改價格會一起更新記帳裡的住宿費。</p>
</div>
<Sheet bind:open title="編輯住宿">
  <label class="field"><span>飯店名稱＊</span><input bind:value={f.name}></label>
  <div class="two">
    <label class="field"><span>入住日</span><input type="date" min="2026-12-01" max="2026-12-31" bind:value={f.a}></label>
    <label class="field"><span>退房日</span><input type="date" min="2026-12-01" max="2026-12-31" bind:value={f.b}></label>
  </div>
  <div class="two">
    <label class="field"><span>價格（NT$）</span><input type="number" inputmode="decimal" bind:value={f.price}></label>
    <label class="field"><span>餐點</span><input bind:value={f.meal} placeholder="例如：含早餐"></label>
  </div>
  <label class="field"><span>地址或 Google 地圖連結（導航用）</span><input bind:value={f.map} inputmode="url" autocapitalize="off"></label>
  {#if err}<p class="xs" style="color:var(--accent)">{err}</p>{/if}
  {#snippet footer()}<button class="btn pri grow" onclick={save}>儲存</button><button class="btn" onclick={() => (open = false)}>取消</button>{/snippet}
</Sheet>
