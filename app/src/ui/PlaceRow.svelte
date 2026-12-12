<script>
  import { app, act } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { navOf } from '../lib/base.js';
  let { p, warn = false, first = false, last = false, onedit, showDate = false } = $props();
  let open = $state(false);
  const done = $derived(Mo.isDone(app.R, p.id));
  const fav = $derived(Mo.isFav(app.R, p.id));
  const nav = $derived(navOf(p));
  const ICON = { 景點: '🏔️', 美食: '🍜', 購物: '🛍️', 溫泉: '♨️', 交通: '🚆', 其他: '📍' };
  const icon = $derived(ICON[p.type] || (Mo.stags(app.R).find(t => t.n === p.type) || {}).e || '📍');
</script>
<div class="pr" class:done class:open data-pid={p.id}>
  <button class="main" onclick={() => (open = !open)} aria-expanded={open}>
    <span class="tm num">{showDate ? (p.date ? Mo.fmtDate(p.date) : '收藏') : (Mo.tk(p.tm) || '--:--')}</span>
    <span class="body">
      <span class="nm">{#if !/^[^\p{L}\p{N}]/u.test(p.name)}<span class="ic" aria-hidden="true">{icon}</span>{/if}{p.name}{#if fav}<span class="fav" aria-label="已收藏">★</span>{/if}</span>
      {#if p.note || p.tr}<span class="note">{[p.note, p.tr].filter(Boolean).join(' · ')}</span>{/if}
      {#if warn}<span class="warn">⚠️ 時間比上一筆早</span>{/if}
    </span>
  </button>
  <button class="tapwrap" aria-pressed={done} aria-label="{done ? '取消完成' : '標記完成'}：{p.name}" onclick={() => act.toggleDone(p.id)}><span class="check {done ? 'on' : ''}">✓</span></button>
  {#if open}
    <div class="acts">
      {#if nav}<a class="btn sm pri" href={nav} target="_blank" rel="noopener">🧭 導航</a>{/if}
      <button class="btn sm" onclick={() => onedit && onedit(p)}>✎ 編輯</button>
      <button class="btn sm" onclick={() => act.toggleFav(p.id)} aria-pressed={fav}>{fav ? '★ 已收藏' : '☆ 收藏'}</button>
      {#if !showDate}
        <button class="btn sm" disabled={first} onclick={() => act.move(p.id, -1)} aria-label="上移">↑</button>
        <button class="btn sm" disabled={last} onclick={() => act.move(p.id, 1)} aria-label="下移">↓</button>
      {/if}
    </div>
  {/if}
</div>
<style>
  .pr { display: grid; grid-template-columns: 1fr auto; align-items: center; padding: 0 var(--s3) 0 0; }
  .main { display: flex; gap: var(--s3); align-items: flex-start; text-align: left; border: 0; background: none; padding: var(--s3) 0 var(--s3) var(--s3); min-height: 60px; width: 100%; }
  .tm { width: 46px; flex: none; font-weight: 800; font-size: var(--f-xs); color: var(--muted); padding-top: 2px; }
  .body { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
  .nm { font-weight: 700; font-size: var(--f-s); word-break: break-word; }
  .ic { margin-right: 6px; }
  .fav { color: var(--star, var(--mustard)); margin-left: 4px; }
  .note { font-size: var(--f-xs); color: var(--muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .open .note { -webkit-line-clamp: unset; display: block; }
  .warn { font-size: var(--f-xs); color: var(--accent); font-weight: 700; }
  .done .nm { text-decoration: line-through; color: var(--muted); }
  .acts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: var(--s2); padding: 0 0 var(--s3) calc(46px + var(--s3) * 2); }
  .acts .btn { min-height: 44px; }
</style>
