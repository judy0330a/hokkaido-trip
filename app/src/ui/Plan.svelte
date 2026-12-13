<script>
  // 行程頁（版面沿用原本網站）：下一個 → 日期 → 當天卡片（進度、新增、時間軸）→ 今日備忘 → 地圖。
  import { app, ui } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { DAYS, DAYLABEL, FLIGHT_NOTES, stayNav } from '../lib/base.js';
  import { jpNow, sunFor, hm } from '../lib/time.js';
  import PlaceRow from './PlaceRow.svelte';
  import PlaceEditor from './PlaceEditor.svelte';
  import DayNote from './DayNote.svelte';
  import NextCard from './NextCard.svelte';
  import MapCard from './MapCard.svelte';
  import Icon from './Icon.svelte';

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

<section class="stack">
  <NextCard />

  <div class="chips days" bind:this={strip}>
    {#each DAYS as d, i}
      <button class="chip day" aria-pressed={ui.day === d} onclick={() => (ui.day = d)}>
        <span class="dn">D{i + 1}</span><b>{Mo.fmtDate(d)} · {Mo.weekday(d)}</b>
      </button>
    {/each}
  </div>

  <div class="card daycard">
    <div class="dayhead">
      <h2 class="dt">{Mo.fmtDate(ui.day)}（週{Mo.weekday(ui.day)}）｜{DAYLABEL[di]}</h2>
    </div>
    <div class="prog row">
      <span class="xs"><b>今日 {doneN}/{items.length}</b></span>
      <div class="bar grow"><i style="width:{items.length ? (doneN / items.length) * 100 : 0}%"></i></div>
    </div>
    <div class="row meta xs muted"><Icon name="sunset" size={18} /> 日落 {hm(sun?.set)}</div>
    <div class="row">
      <button class="btn pri sm" onclick={() => (edit = { preset: { date: ui.day } })} data-add><Icon name="plus" size={18} />新增行程</button>
    </div>
    {#if FLIGHT_NOTES[ui.day]}<div class="fn s">{#if !/^[^\p{L}\p{N}]/u.test(FLIGHT_NOTES[ui.day])}<Icon name="plane" size={20} />{/if}<span>{FLIGHT_NOTES[ui.day]}</span></div>{/if}
    {#if stay}
      <a class="stay" href={stayNav(stay)} target="_blank" rel="noopener">
        <Icon name="bed" size={22} />
        <span class="grow"><span class="xs muted">今晚住</span><br><b class="s">{stay.name}</b>{#if stay.meal}<span class="xs muted"> · {stay.meal}</span>{/if}</span>
        <span class="pinb"><Icon name="pin" size={20} /></span>
      </a>
    {/if}
    <div class="tl">
      {#each items as p, i (p.id)}
        <PlaceRow {p} warn={Mo.timeWarn(items, i)} first={i === 0} last={i === items.length - 1} onedit={x => (edit = { id: x.id })} />
      {:else}
        <div class="empty">今天先留白，享受旅程的節奏。</div>
      {/each}
    </div>
  </div>

  <DayNote date={ui.day} />
  <MapCard day={ui.day} />
</section>
<PlaceEditor bind:target={edit} />

<style>
  .days { margin: 0 -16px; padding: 2px 16px 6px; }
  .day { min-height: 46px; gap: 6px; padding: 0 14px 0 6px; }
  .dn { background: var(--ink); color: var(--card); border-radius: 999px; font-size: 11px; padding: 1px 7px; font-weight: 700; }
  .day[aria-pressed='true'] .dn { background: var(--on-hi); color: var(--mustard); }
  .daycard { padding-bottom: var(--s2); }
  .dt { font-size: var(--f-m); font-weight: 700; padding-bottom: var(--s3); border-bottom: 1.5px solid var(--line); }
  .prog { margin: var(--s3) 0 var(--s1); }
  .bar { height: 12px; border-radius: 999px; background: var(--card); border: var(--bw) solid var(--input-edge, var(--edge)); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--green); border-radius: 999px; }
  .meta { margin-bottom: var(--s3); gap: 4px; }
  .fn { display: flex; gap: var(--s2); align-items: flex-start; margin-top: var(--s3); padding: var(--s3); border-left: 4px solid var(--mustard); background: color-mix(in srgb, var(--mustard) 18%, transparent); border-radius: 4px 12px 12px 4px; }
  .stay { display: flex; align-items: center; gap: var(--s3); margin-top: var(--s3); padding: var(--s3); border-left: 4px solid var(--sky1); background: color-mix(in srgb, var(--sky1) 14%, transparent); border-radius: 4px 12px 12px 4px; text-decoration: none; color: inherit; }
  .pinb { width: 40px; height: 40px; border-radius: 50%; border: var(--bw) solid var(--edge); background: var(--card); display: inline-flex; align-items: center; justify-content: center; flex: none; }
  .tl { margin: var(--s3) calc(var(--s4) * -1) 0; }
  .tl > :global(* + *) { border-top: 1.5px dashed var(--line); }
</style>
