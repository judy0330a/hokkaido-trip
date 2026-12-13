<script>
  import Icon from './Icon.svelte';
  import { app, ui, act, ask, toast } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { PKT } from '../lib/base.js';
  import Sheet from './Sheet.svelte';
  const N = $derived(Mo.names(app.R));
  let text = $state(''), open = $state(false), f = $state({}), hideDone = $state(false);
  const items = $derived(ui.listTab === 'memo' ? [] : Mo.list(app.R, ui.listTab));
  const shown = $derived(items.filter(x => (ui.owner === 'all' || String(x.w === 0 || x.w === 1 ? x.w : 2) === ui.owner) && !(hideDone && x.d)));
  const groups = $derived.by(() => {
    if (ui.listTab !== 'pk') return [['', shown]];
    const order = [...Object.keys(PKT)], g = {};
    for (const x of shown) { const c = x.c || Mo.pkCat(x.t); (g[c] = g[c] || []).push(x); if (!order.includes(c)) order.push(c); }
    return order.filter(c => g[c]).map(c => [c, g[c]]);
  });
  const done = $derived(items.filter(x => x.d).length);
  const own = x => (x.w === 0 ? N[0] : x.w === 1 ? N[1] : '共用');
  function add() { if (!text.trim()) return; act.addItem(ui.listTab, text, ui.owner === '0' ? 0 : ui.owner === '1' ? 1 : 2); text = ''; }
  function edit(x) { f = { id: x.id, t: x.t, c: x.c || '', w: x.w === 0 || x.w === 1 ? x.w : 2 }; open = true; }
  function save() { if (!f.t.trim()) return; const o = { t: f.t.trim(), w: f.w }; if (ui.listTab === 'pk') o.c = f.c || Mo.pkCat(f.t); act.saveItem(ui.listTab, f.id, o); open = false; }
  async function del() { const a = await ask('刪除這個項目？', `<p>「${String(f.t).replace(/[<>&]/g, '')}」</p>`, [['ok', '確定刪除', 1], ['no', '取消']]); if (a === 'ok') { open = false; act.deleteItem(ui.listTab, f.id); } }
  let memo = $state(''), mf = false, mt = 0, mst = $state('');
  $effect(() => { const v = Mo.memo(app.R); if (!mf) memo = v; });
  function msave() { clearTimeout(mt); if (memo !== Mo.memo(app.R)) act.setMemo(memo); mst = '已儲存'; setTimeout(() => (mst = ''), 1500); }
  let pop = $state(null); function popIt(id) { pop = id; setTimeout(() => { if (pop === id) pop = null; }, 400); }
</script>
<h2 class="l pt">行李・購物清單</h2>

<div class="seg" role="group" aria-label="清單">
  {#each [['pk', '行李', 'suitcase'], ['sh', '購物', 'bag'], ['todo', '待辦', 'checklist'], ['memo', '備忘', 'note']] as [k, l, ic]}
    <button aria-pressed={ui.listTab === k} onclick={() => (ui.listTab = k)} data-lt={k}><Icon name={ic} size={18} /> {l}</button>
  {/each}
</div>

{#if ui.listTab === 'memo'}
  <label class="card" style="display:block;margin-top:12px">
    <span class="row"><span class="label grow">備忘錄（兩人共用，自動儲存）</span><small class="xs muted">{mst}</small></span>
    <textarea class="input" style="min-height:50vh;margin-top:8px" bind:value={memo} oninput={() => { mst = '…'; clearTimeout(mt); mt = setTimeout(msave, 700); }}
      onfocus={() => (mf = true)} onblur={() => { mf = false; msave(); }} data-testid="memo"></textarea>
  </label>
{:else}
  <div class="stack" style="margin-top:12px">
    <form class="row" onsubmit={e => { e.preventDefault(); add(); }}>
      <input class="input grow" bind:value={text} placeholder="新增{Mo.LISTS[ui.listTab]}項目（{ui.owner === '0' ? N[0] : ui.owner === '1' ? N[1] : '共用'}）…" aria-label="新增項目" data-testid="additem">
      <button class="btn pri" type="submit">新增</button>
    </form>
    <div class="chips">
      {#each [['all', '全部'], ['2', '共用'], ['0', N[0]], ['1', N[1]]] as [k, l]}<button class="chip" aria-pressed={ui.owner === k} onclick={() => (ui.owner = k)}>{#if k === '0' || k === '2'}<img class="av" src="./img/headpig.webp" alt="">{/if}{#if k === '1' || k === '2'}<img class="av" src="./img/headgoat.webp" alt="">{/if}{l}</button>{/each}
      <button class="chip" aria-pressed={hideDone} onclick={() => (hideDone = !hideDone)}>隱藏已完成</button>
    </div>
    <div class="row"><div class="bar grow"><i style="width:{items.length ? (done / items.length) * 100 : 0}%"></i></div><span class="xs muted num">{done} / {items.length} 完成</span></div>
    {#each groups as [g, L] (g)}
      {#if g}<div class="label" style="margin-top:12px">{g}</div>{/if}
      <div class="list">
        {#each L as x (x.id)}
          <div class="li" class:done={x.d} class:flash={ui.flash === String(x.id)}>
            <button class="tapwrap" onclick={() => { if (!x.d) popIt(x.id); act.toggleItem(ui.listTab, x.id); }} aria-label="{x.d ? '取消完成' : '完成'}：{x.t}" aria-pressed={!!x.d} data-item={x.t}>
              <span class="check {x.d ? 'on' : ''} {pop === x.id ? 'pop' : ''}"><Icon name="check" size={18} /></span>
            </button>
            <button class="grow it" onclick={() => edit(x)}><span class="li-t">{x.t}</span></button>
            <span class="tag {x.w === 0 || x.w === 1 ? 'mustard' : ''}">{own(x)}</span>
          </div>
        {/each}
      </div>
    {:else}
      <div class="empty">清單是空的</div>
    {/each}
  </div>
{/if}
<Sheet bind:open title="編輯項目">
  <label class="field"><span>項目</span><input bind:value={f.t}></label>
  {#if ui.listTab === 'pk'}<label class="field"><span>分類</span><select bind:value={f.c}>{#each [...new Set([...Object.keys(PKT), f.c].filter(Boolean))] as c}<option>{c}</option>{/each}</select></label>{/if}
  <span class="field"><span>負責人</span></span>
  <div class="seg">{#each [[2, '共用'], [0, N[0]], [1, N[1]]] as [w, l]}<button type="button" aria-pressed={f.w === w} onclick={() => (f.w = w)}>{l}</button>{/each}</div>
  {#snippet footer()}
    <button class="btn pri grow" onclick={save}>儲存</button><button class="btn" onclick={() => (open = false)}>取消</button>
    <button class="icon-btn danger" aria-label="刪除這個項目" onclick={del}><Icon name="trash" size={22} /></button>
  {/snippet}
</Sheet>
<style>
  .av { height: 20px; width: auto; margin-right: -2px; }
  .seg button { display: inline-flex; align-items: center; justify-content: center; gap: 4px; padding: 0 4px; }
  .pt { margin: var(--s2) 0 var(--s3); font-weight: 700; }
  .it { border: 0; background: none; text-align: left; font: inherit; color: inherit; min-height: 48px; padding: 0; word-break: break-word; }
  .li { padding: 0 var(--s3) 0 0; }
  .bar { height: 12px; border-radius: 999px; background: var(--card); border: var(--bw) solid var(--edge); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--green); }
</style>
