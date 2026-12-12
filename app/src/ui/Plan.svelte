<script>
  import { app, ui } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { DAYS, DAYLABEL, FLIGHT_NOTES, stayNav } from '../lib/base.js';
  import { jpNow, sunFor, hm } from '../lib/time.js';
  import PlaceRow from './PlaceRow.svelte';
  import PlaceEditor from './PlaceEditor.svelte';
  import Spots from './Spots.svelte';
  import Stays from './Stays.svelte';
  import DayNote from './DayNote.svelte';

  if (!ui.day) { const t = jpNow().date; ui.day = DAYS.includes(t) ? t : DAYS[0]; }
  let edit = $state(null);
  const all = $derived(Mo.places(app.R));
  const items = $derived(Mo.daySpots(app.R, ui.day, all));
  const di = $derived(DAYS.indexOf(ui.day));
  const stay = $derived(Mo.stayOn(app.R, ui.day));
  const doneN = $derived(items.filter(p => Mo.isDone(app.R, p.id)).length);
  const sun = $derived(sunFor(ui.day, items.find(p => p.area)?.area || '札幌'));
  let strip = $state();
  $effect(() => { const b = strip?.querySelector('[aria-pressed=true]'); if (b) b.scrollIntoView({ inline: 'center', block: 'nearest' }); });
</script>

<div class="seg" role="group" aria-label="切換">
  {#each [['plan', '📅 每日行程'], ['spots', '⭐ 景點收藏'], ['stays', '🛏️ 住宿']] as [k, l]}
    <button aria-pressed={ui.planView === k} onclick={() => (ui.planView = k)}>{l}</button>
  {/each}
</div>

{#if ui.planView === 'plan'}
  <div class="chips days" bind:this={strip} style="margin-top:12px">
    {#each DAYS as d, i}
      <button class="chip day" aria-pressed={ui.day === d} onclick={() => (ui.day = d)}>
        <b>{Mo.fmtDate(d)}</b><span>{DAYLABEL[i]}</span>
      </button>
    {/each}
  </div>
  <div class="dayhead">
    <div class="grow">
      <h2 class="l">{Mo.fmtDate(ui.day)}（{Mo.weekday(ui.day)}）{DAYLABEL[di]}</h2>
      <p class="xs muted">{doneN} / {items.length} 完成 · 🌇 日落 {hm(sun?.set)}</p>
    </div>
    <button class="btn pri" onclick={() => (edit = { preset: { date: ui.day } })} data-add>＋ 新增</button>
  </div>
  {#if FLIGHT_NOTES[ui.day]}<div class="card flat fn s">{FLIGHT_NOTES[ui.day]}</div>{/if}
  <DayNote date={ui.day} />
  <div class="list" style="margin-top:12px">
    {#each items as p, i (p.id)}
      <PlaceRow {p} warn={Mo.timeWarn(items, i)} first={i === 0} last={i === items.length - 1} onedit={x => (edit = { id: x.id })} />
    {:else}
      <div class="empty">今天先留白，享受旅程的節奏。</div>
    {/each}
  </div>
  {#if stay}
    <a class="card stay" href={stayNav(stay)} target="_blank" rel="noopener">
      <span class="label">🏨 今晚住</span><b class="s">{stay.name}</b><span class="xs muted">{stay.meal || ''} · 導航 ›</span>
    </a>
  {/if}
{:else if ui.planView === 'spots'}
  <Spots onedit={x => (edit = x)} />
{:else}
  <Stays />
{/if}
<PlaceEditor bind:target={edit} />

<style>
  .days { margin: 0 -16px; padding: 0 16px 4px; }
  .day { flex-direction: column; min-height: 56px; min-width: 76px; gap: 0; line-height: 1.2; justify-content: center; }
  .day span { font-weight: 500; font-size: 11px; opacity: .85; }
  .dayhead { display: flex; align-items: center; gap: var(--s3); margin: var(--s4) 0 var(--s3); }
  .fn { margin-bottom: var(--s3); background: var(--mustard-soft); border-style: dashed; box-shadow: none; }
  .stay { display: flex; flex-direction: column; gap: 2px; margin-top: var(--s3); text-decoration: none; }
</style>
