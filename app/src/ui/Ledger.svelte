<script>
  import Icon from './Icon.svelte';
  import { app, ui } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { DAYS } from '../lib/base.js';
  import ExpenseEditor from './ExpenseEditor.svelte';
  let edit = $state(null), day = $state('all'), showCats = $state(false);
  const c = $derived(Mo.calc(app.R));
  const N = $derived(Mo.names(app.R));
  const st = $derived(Mo.settleText(app.R, c));
  const bycat = $derived(Mo.byCategory(app.R, c));
  const days = $derived([...new Set(c.E.map(x => x.d).filter(Boolean))].sort());
  const groups = $derived.by(() => {
    const L = day === 'all' ? c.E : c.E.filter(x => x.d === day);
    const g = {}; for (const x of L) (g[x.d || ''] = g[x.d || ''] || []).push(x);
    return Object.entries(g).sort((a, b) => b[0].localeCompare(a[0]));
  });
  const COLORS = ['var(--accent)', 'var(--green)', 'var(--mustard)', 'var(--muted)', '#8a6fb3', '#6d9bb0'];
  const who = x => (x.p == null ? '未指定' : N[x.p] + ' 付');
  const how = x => { if (x.p == null) return ''; const b = Mo.bearOf(x); return b === 'both' ? '平分' : N[+b] + ' 負擔'; };
  const money = x => (x.c === '¥' ? '¥' : 'NT$') + (Number(x.a) || 0).toLocaleString();
</script>
<h2 class="l pt">旅費記帳</h2>

<section class="stack">
  <div class="card hero sum">
    <div class="label">總支出（換算台幣，¥1＝NT${c.r}）</div>
    <div class="xl num">NT${Math.round(c.total).toLocaleString()}</div>
    <div class="xs muted num">日圓 ¥{c.jpy.toLocaleString()} · 台幣 NT${c.ntd.toLocaleString()}</div>
    <div class="settle" data-testid="settle">
      {#if st.zero}<b class="m">{c.pendN ? '已指定的部分互不相欠' : '目前互不相欠'}</b>
      {:else}<span class="s"><b>{st.from}</b> 要給 <b>{st.to}</b></span><b class="l num">NT${st.amount.toLocaleString()}</b>{/if}
    </div>
    <div class="xs muted">
      {#each N as n, i}<div class="row"><b class="grow">{n}</b><span class="num">已付 NT${Math.round(c.paid[i]).toLocaleString()} · 應負擔 NT${Math.round(c.bear[i]).toLocaleString()}</span></div>{/each}
    </div>
  </div>
  {#if c.pendN}
    <div class="card flat pend s"><Icon name="hourglass" size={18} /> 有 <b>{c.pendN}</b> 筆（NT${Math.round(c.pend).toLocaleString()}）還沒選「誰付、怎麼分」，<b>尚未列入結算</b>。點那一筆選好就會算進去。</div>
  {/if}
  <button class="btn pri block" onclick={() => (edit = { new: true })} data-addexp>＋ 記一筆</button>

  {#if bycat.length}
    <button class="card cats" onclick={() => (showCats = !showCats)} aria-expanded={showCats}>
      <div class="row"><span class="label grow">分類</span><span class="xs muted">{showCats ? '收起' : '展開'}</span></div>
      <div class="stackbar">{#each bycat as [k, v], i}<i style="flex:{v};background:{COLORS[i % 6]}" title={k}></i>{/each}</div>
      {#if showCats}
        {#each bycat as [k, v], i}
          <div class="row crow"><span class="dot" style="background:{COLORS[i % 6]}"></span><span class="grow">{Mo.catEmoji(app.R, k)} {k}</span><span class="xs muted">{Math.round((v / c.total) * 100)}%</span><b class="num">NT${Math.round(v).toLocaleString()}</b></div>
        {/each}
      {/if}
    </button>
  {/if}

  <div class="sec"><h2><Icon name="list" size={20} /> 消費明細</h2><span class="xs muted">{c.E.length} 筆</span></div>
  <div class="chips">
    <button class="chip" aria-pressed={day === 'all'} onclick={() => (day = 'all')}>全部</button>
    {#each days as d}<button class="chip" aria-pressed={day === d} onclick={() => (day = d)}>{Mo.fmtDate(d)}</button>{/each}
  </div>
  {#each groups as [d, L] (d)}
    {@const sum = L.reduce((a, x) => a + Mo.twd(x, c.r), 0)}
    <div class="dh row"><b class="grow s">{d ? Mo.fmtDate(d) + '（' + Mo.weekday(d) + '）' : '未填日期'}</b><span class="xs muted num">NT${Math.round(sum).toLocaleString()}</span></div>
    <div class="list">
      {#each L as x (x.id)}
        <button class="li ex" class:flash={ui.flash === String(x.id)} onclick={() => (edit = { id: x.id })} data-exp={x.id}>
          <span class="em" aria-hidden="true">{Mo.catEmoji(app.R, x.k)}</span>
          <span class="grow txt"><span class="li-t">{x.n}</span><span class="xs muted">{x.k} · {who(x)}{how(x) ? ' · ' + how(x) : ''}</span></span>
          <span class="amt num"><b>{money(x)}</b>{#if x.c === '¥'}<span class="xs muted">≈NT${Math.round(Mo.twd(x, c.r)).toLocaleString()}</span>{/if}{#if Mo.isPend(x)}<span class="tag mustard">待指定</span>{/if}</span>
        </button>
      {/each}
    </div>
  {:else}
    <div class="empty">還沒有記帳</div>
  {/each}
</section>
<ExpenseEditor bind:target={edit} />

<style>
  .pt { margin: var(--s2) 0 var(--s3); font-weight: 700; }
  .sum { display: flex; flex-direction: column; gap: 4px; }
  .settle { display: flex; align-items: baseline; justify-content: space-between; gap: var(--s2); flex-wrap: wrap; background: var(--mustard); color: var(--on-hi); border: var(--bw) solid var(--edge); border-radius: 16px; padding: var(--s3); margin: var(--s2) 0; }
  .pend { background: var(--mustard-soft); border-style: dashed; box-shadow: none; }
  .cats { text-align: left; width: 100%; font: inherit; color: inherit; }
  .stackbar { display: flex; height: 16px; border-radius: 999px; overflow: hidden; margin-top: var(--s2); gap: 2px; border: var(--bw) solid var(--edge); background: var(--edge); }
  .crow { padding: 6px 0; }
  .dot { width: 12px; height: 12px; border-radius: 50%; flex: none; border: 1.5px solid var(--edge); }
  .dh { margin: var(--s4) 0 var(--s2); }
  .ex { width: 100%; border: 0; background: none; text-align: left; font: inherit; color: inherit; padding: 6px var(--s3); min-height: 54px; }
  .em { font-size: 20px; width: 28px; text-align: center; }
  .txt { display: flex; flex-direction: column; line-height: 1.3; }
  .txt .li-t { word-break: break-word; }
  .amt { display: flex; flex-direction: column; align-items: flex-end; line-height: 1.3; }
</style>
