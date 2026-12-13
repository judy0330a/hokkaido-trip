<script>
  import { app, act, ui } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { navOf } from '../lib/base.js';
  import Icon from './Icon.svelte';
  let { p, warn = false, first = false, last = false, onedit, showDate = false } = $props();
  let open = $state(false), pop = $state(false);
  const done = $derived(Mo.isDone(app.R, p.id));
  const fav = $derived(Mo.isFav(app.R, p.id));
  const nav = $derived(navOf(p));
  const ICON = { 景點: 'mountain', 美食: 'bowl', 購物: 'bag', 溫泉: 'onsen', 交通: 'train', 其他: 'pin' };
  const custom = $derived(ICON[p.type] ? '' : (Mo.stags(app.R).find(t => t.n === p.type) || {}).e || '');
</script>
<div class="pr" class:done class:open class:flash={ui.flash === String(p.id)} data-pid={p.id}>
  <button class="main" onclick={() => (open = !open)} aria-expanded={open}>
    <span class="tm num">{showDate ? (p.date ? Mo.fmtDate(p.date) : '收藏') : (Mo.tk(p.tm) || '--:--')}</span>
    <span class="body">
      <span class="nm">{#if !/^[^\p{L}\p{N}]/u.test(p.name)}<span class="ic" aria-hidden="true">{#if custom}{custom}{:else}<Icon name={ICON[p.type] || 'pin'} size={18} />{/if}</span>{/if}{p.name}{#if fav}<span class="fav" aria-label="已收藏"><Icon name="star" size={15} /></span>{/if}</span>
      {#if p.note || p.tr}<span class="note">{[p.note, p.tr].filter(Boolean).join(' · ')}</span>{/if}
      {#if warn}<span class="warn"><Icon name="warn" size={14} /> 時間比上一筆早</span>{/if}
    </span>
  </button>
  <span class="side">
  {#if nav && !showDate}<a class="pinbtn" href={nav} target="_blank" rel="noopener" aria-label="導航到 {p.name}"><Icon name="pin" size={22} /></a>{/if}
  <button class="tapwrap" aria-pressed={done} aria-label="{done ? '取消完成' : '標記完成'}：{p.name}" onclick={() => { if (!done) { pop = true; setTimeout(() => (pop = false), 400); } act.toggleDone(p.id); }}><span class="check {done ? 'on' : ''} {pop ? 'pop' : ''}"><Icon name="check" size={18} /></span></button>
  </span>
  {#if open}
    <div class="acts">
      {#if nav}<a class="btn sm pri" href={nav} target="_blank" rel="noopener"><Icon name="pin" size={18} />導航</a>{/if}
      <button class="btn sm" onclick={() => onedit && onedit(p)}><Icon name="pencil" size={18} />編輯</button>
      <button class="btn sm" onclick={() => act.toggleFav(p.id)} aria-pressed={fav}><Icon name={fav ? 'star' : 'starOff'} size={18} />{fav ? '已收藏' : '收藏'}</button>
      {#if !showDate}
        <button class="btn sm" disabled={first} onclick={() => act.move(p.id, -1)} aria-label="上移"><Icon name="up" size={18} /></button>
        <button class="btn sm" disabled={last} onclick={() => act.move(p.id, 1)} aria-label="下移"><Icon name="down" size={18} /></button>
      {/if}
    </div>
  {/if}
</div>
<style>
  .pr { display: grid; grid-template-columns: 1fr auto; align-items: center; padding: 0 var(--s3) 0 0; }
  .main { display: flex; gap: var(--s3); align-items: flex-start; text-align: left; border: 0; background: none; padding: var(--s3) 0 var(--s3) var(--s3); min-height: 60px; width: 100%; }
  .tm { width: 50px; flex: none; font-weight: 700; font-size: var(--f-s); color: var(--accent); padding: 1px 8px 0 0; margin-right: -2px; border-right: 2px dashed var(--line); align-self: stretch; }
  .side { display: flex; align-items: center; gap: 2px; }
  .pinbtn { width: 42px; height: 42px; border-radius: 50%; border: var(--bw) solid var(--edge); background: var(--card); box-shadow: var(--sticker-s); display: inline-flex; align-items: center; justify-content: center; color: var(--ink); }
  .pinbtn:active { transform: translateY(1px); }
  .body { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
  .nm { font-weight: 700; font-size: var(--f-s); word-break: break-word; }
  .ic { margin-right: 6px; display: inline-flex; vertical-align: -3px; }
  .fav { margin-left: 4px; display: inline-flex; vertical-align: -2px; }
  .note { font-size: var(--f-xs); color: var(--muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .open .note { -webkit-line-clamp: unset; display: block; }
  .warn { font-size: var(--f-xs); color: var(--accent); font-weight: 700; }
  .done .tm { color: var(--done-ink); }
  .acts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: var(--s2); padding: 0 0 var(--s3) calc(46px + var(--s3) * 2); }
  .acts .btn { min-height: 44px; }
</style>
