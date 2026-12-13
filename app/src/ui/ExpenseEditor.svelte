<script>
  import Icon from './Icon.svelte';
  import { app, act, ask, toast } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { DAYS } from '../lib/base.js';
  import { jpNow } from '../lib/time.js';
  import Sheet from './Sheet.svelte';
  let { target = $bindable(null) } = $props();
  let open = $state(false), f = $state({}), before = null, err = $state(''), newCat = $state('');
  const N = $derived(Mo.names(app.R));
  $effect(() => {
    if (!target) { open = false; return; }
    const x = target.id ? JSON.parse(app.R['exp/' + target.id] || 'null') : null;
    const t = jpNow().date;
    const src = x || { n: '', a: '', c: '¥', k: Mo.cats(app.R)[0]?.n || '飲食', d: DAYS.includes(t) ? t : DAYS[0], p: 0, s: 'both' };
    before = { n: src.n, a: src.a, c: src.c, k: src.k, d: src.d, p: src.p ?? null, s: src.p == null ? null : Mo.bearOf(src) };
    f = { n: src.n, a: src.a, c: src.c || '¥', k: src.k, d: src.d, p: src.p == null ? '' : String(src.p), s: src.p == null ? '' : Mo.bearOf(src) };
    err = ''; newCat = ''; open = true;
  });
  const twd = $derived(f.c === '¥' && Number(f.a) ? Math.round(Number(f.a) * Mo.rate(app.R)) : null);
  function save() {
    const n = String(f.n || '').trim(), a = Number(f.a);
    if (!n) { err = '請填品項'; return; }
    if (!(a > 0)) { err = '請填金額'; return; }
    if (f.p === '' || f.s === '') { err = '請選好「誰先付」和「怎麼分」'; return; }
    const o = { n, a, c: f.c, k: f.k, d: f.d, p: Number(f.p), s: f.s };
    act.saveExpense(target.id, o, target.id ? before : null);
    toast(target.id ? '已儲存' : `已記一筆：${n}`);
    target = null;
  }
  async function del() {
    const a = await ask('刪除這一筆？', `<p>「${String(f.n || '').replace(/[<>&]/g, '')}」</p><p class="muted">刪除後 5 秒內可以按「復原」。</p>`, [['ok', '確定刪除', 1], ['no', '取消']]);
    if (a === 'ok') { const id = target.id; target = null; act.deleteExpense(id); }
  }
  function addCat() { const n = newCat.trim(); if (!n) return; act.addCat(n); f.k = n; newCat = ''; }
</script>
<Sheet bind:open title={target?.id ? '修改這一筆' : '記一筆'} onclose={() => (target = null)}>
  <label class="field"><span>品項＊</span><input bind:value={f.n} autocomplete="off" placeholder="例如：拉麵" data-f="n"></label>
  <span class="field"><span>金額＊</span></span>
  <div class="row">
    <input class="input grow" type="number" inputmode="decimal" bind:value={f.a} aria-label="金額" data-f="a">
    <div class="seg cur" role="group" aria-label="幣別">
      <button type="button" aria-pressed={f.c === '¥'} onclick={() => (f.c = '¥')}>¥ 日圓</button>
      <button type="button" aria-pressed={f.c === 'NT$'} onclick={() => (f.c = 'NT$')}>NT$</button>
    </div>
  </div>
  {#if twd}<p class="xs muted" style="margin:4px 0 0">約 NT${twd.toLocaleString()}</p>{/if}
  <span class="field"><span>誰先付＊</span></span>
  <div class="seg" role="group" aria-label="誰先付">
    {#each N as n, i}<button type="button" aria-pressed={f.p === String(i)} onclick={() => (f.p = String(i))} data-p={i}>{n}</button>{/each}
  </div>
  <span class="field"><span>怎麼分＊</span></span>
  <div class="seg" role="group" aria-label="怎麼分">
    <button type="button" aria-pressed={f.s === 'both'} onclick={() => (f.s = 'both')} data-s="both">兩人平分</button>
    {#each N as n, i}<button type="button" aria-pressed={f.s === String(i)} onclick={() => (f.s = String(i))} data-s={i}>{n} 負擔</button>{/each}
  </div>
  <div class="two">
    <label class="field"><span>分類</span><select bind:value={f.k} data-f="k">{#each Mo.cats(app.R) as c}<option value={c.n}>{c.e} {c.n}</option>{/each}</select></label>
    <label class="field"><span>日期</span><select bind:value={f.d} data-f="d">{#each DAYS as d}<option value={d}>{Mo.fmtDate(d)}（{Mo.weekday(d)}）</option>{/each}</select></label>
  </div>
  <div class="row" style="margin-top:8px"><input class="input grow" bind:value={newCat} placeholder="新增分類（例如：咖啡）" aria-label="新增分類"><button class="btn" onclick={addCat}>新增</button></div>
  {#if err}<p class="xs" style="color:var(--accent);font-weight:700">{err}</p>{/if}
  {#snippet footer()}
    <button class="btn pri grow" onclick={save} data-save>儲存</button>
    <button class="btn" onclick={() => (target = null)}>取消</button>
    {#if target?.id}<button class="icon-btn danger" aria-label="刪除這一筆" onclick={del} data-del><Icon name="trash" size={22} /></button>{/if}
  {/snippet}
</Sheet>
<style>.cur { flex: none; } .cur button { padding: 0 10px; }</style>
