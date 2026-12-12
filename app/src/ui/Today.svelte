<script>
  import { app, ui, act } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { DAYS, DAYLABEL, FLIGHT_NOTES, navOf, stayNav, ROUTE } from '../lib/base.js';
  import { jpNow, sunFor, hm, until } from '../lib/time.js';
  import Sprite from './Sprite.svelte';
  import DayNote from './DayNote.svelte';

  // ?now=2026-12-20T14:30 lets you preview any moment of the trip
  const fake = new URLSearchParams(location.search).get('now');
  const nowFn = () => (fake ? (() => { const [d, t] = fake.split('T'); const [h, m] = (t || '12:00').split(':'); return { date: d, min: +h * 60 + +m }; })() : jpNow());
  let now = $state(nowFn());
  $effect(() => { const t = setInterval(() => { now = nowFn(); }, 30000); return () => clearInterval(t); });

  const all = $derived(Mo.places(app.R));
  const inTrip = $derived(DAYS.includes(now.date));
  const before = $derived(now.date < DAYS[0]);
  const date = $derived(inTrip ? now.date : before ? DAYS[0] : DAYS[DAYS.length - 1]);
  const di = $derived(DAYS.indexOf(date));
  const items = $derived(Mo.daySpots(app.R, date, all));
  const daysLeft = $derived(Math.round((new Date(DAYS[0] + 'T00:00:00') - new Date(now.date + 'T00:00:00')) / 864e5));

  // what is happening now, and what comes next
  const timed = $derived(items.map(p => ({ p, m: Mo.t2m(p.tm) })));
  const nextI = $derived(inTrip ? timed.findIndex(x => x.m != null && x.m > now.min && !Mo.isDone(app.R, x.p.id)) : 0);
  const next = $derived(nextI >= 0 ? timed[nextI] : null);
  const current = $derived.by(() => {
    if (!inTrip) return null;
    let c = null; for (const x of timed) if (x.m != null && x.m <= now.min && now.min - x.m < 180 && !Mo.isDone(app.R, x.p.id)) c = x;
    return c;
  });
  const focus = $derived(current || next);
  const rest = $derived(next ? timed.slice(nextI + 1).filter(x => !Mo.isDone(app.R, x.p.id)).slice(0, 4) : []);
  const doneN = $derived(items.filter(p => Mo.isDone(app.R, p.id)).length);
  const area = $derived(items.find(p => p.area)?.area || '札幌');
  const sun = $derived(sunFor(date, area));
  const stay = $derived(Mo.stayOn(app.R, date));
  const scene = $derived.by(() => {
    if (!inTrip) return before ? 'hurry' : 'onsen';
    const h = now.min / 60, t = focus?.p?.type;
    if (h < 6 || h >= 23) return 'sleep';
    if (h < 8.5) return 'wake';
    if (t === '交通') return 'hurry';
    if (t === '美食') return 'eat';
    if (t === '購物') return 'shop';
    if (t === '溫泉' || h >= 20) return 'onsen';
    return 'photo';
  });
  const sceneText = $derived({ sleep: '晚安，明天繼續冒險！', wake: '起床囉！今天要去哪裡？', hurry: inTrip ? '出發囉！' : '準備出發去北海道！', eat: '吃飯時間到！', shop: '買買買～', onsen: inTrip ? '泡個溫泉，辛苦啦' : '旅程結束，辛苦啦！', photo: '下一站去哪裡？' }[scene]);
  const c = $derived(Mo.calc(app.R));
  const pk = $derived(Mo.list(app.R, 'pk'));
  function goPlan() { ui.day = date; ui.planView = 'plan'; ui.tab = 'plan'; window.scrollTo({ top: 0 }); }
</script>

<section class="stack">
  <div class="card hero scene">
    <div class="sc-txt">
      {#if inTrip}
        <div class="label">DAY {di + 1} / {DAYS.length} · {Mo.fmtDate(date)}（{Mo.weekday(date)}）</div>
        <h2 class="l">{DAYLABEL[di]}</h2>
      {:else if before}
        <div class="label">{Mo.fmtDate(DAYS[0])} 出發</div>
        <h2 class="xl num">還有 {daysLeft} 天</h2>
      {:else}
        <div class="label">旅程結束</div>
        <h2 class="l">歡迎回家！</h2>
      {/if}
      <p class="muted s">{sceneText}</p>
    </div>
    <div class="sc-art"><Sprite name={scene} height={92} /></div>
  </div>

  {#if inTrip && focus}
    <div class="card next" data-testid="next">
      <div class="row">
        <span class="tag {current ? 'accent' : 'mustard'}">{current ? '進行中' : '下一站'}</span>
        <span class="muted xs num">{focus.p.tm ? Mo.tk(focus.p.tm) : ''}{!current && focus.m != null ? ' · ' + until(focus.m - now.min) : ''}</span>
      </div>
      <h3 class="l nm">{focus.p.name}</h3>
      {#if focus.p.note || focus.p.tr}<p class="muted s">{[focus.p.note, focus.p.tr].filter(Boolean).join(' · ')}</p>{/if}
      <div class="row acts">
        {#if navOf(focus.p)}<a class="btn pri grow" href={navOf(focus.p)} target="_blank" rel="noopener">🧭 導航</a>{/if}
        <button class="btn grow" onclick={() => act.toggleDone(focus.p.id)}>✓ 完成</button>
      </div>
    </div>
  {:else if inTrip}
    <div class="card"><p class="m"><b>今天的行程都完成了 🎉</b></p><p class="muted s">{doneN} / {items.length} 完成</p></div>
  {/if}

  {#if inTrip}<DayNote {date} />{/if}

  {#if inTrip && rest.length}
    <div class="sec"><h2>接下來</h2><button class="btn ghost sm" onclick={goPlan}>看全部 {items.length} 項 ›</button></div>
    <div class="list">
      {#each rest as x (x.p.id)}
        <div class="li"><span class="num t">{Mo.tk(x.p.tm) || '--:--'}</span><span class="grow ell">{x.p.name}</span>
          {#if navOf(x.p)}<a class="icon-btn ghost" href={navOf(x.p)} target="_blank" rel="noopener" aria-label="導航到 {x.p.name}">🧭</a>{/if}</div>
      {/each}
    </div>
  {/if}

  <div class="tiles">
    <div class="card tile">
      <div class="label">🌅 日出 / 🌇 日落</div>
      <div class="m num"><b>{hm(sun?.rise)}</b> / <b>{hm(sun?.set)}</b></div>
      <div class="xs muted">{area}{inTrip && sun && now.min < sun.set && sun.set - now.min < 120 ? ' · ' + until(sun.set - now.min) + '天黑' : ''}</div>
    </div>
    {#if stay}
      <a class="card tile lnk" href={stayNav(stay)} target="_blank" rel="noopener">
        <div class="label">🏨 今晚住</div>
        <div class="s ell2"><b>{stay.name}</b></div>
        <div class="xs muted">{stay.meal || ''} · 導航 ›</div>
      </a>
    {:else}
      <div class="card tile"><div class="label">🗺️ 路線</div><div class="s"><b>{ROUTE.join(' → ')}</b></div></div>
    {/if}
  </div>

  {#if before}
    {@const pkDone = pk.filter(x => x.d).length}
    <div class="card">
      <div class="label">行李準備</div>
      <div class="row"><div class="bar grow"><i style="width:{pk.length ? (pkDone / pk.length) * 100 : 0}%"></i></div><b class="num">{pkDone}/{pk.length}</b></div>
      <button class="btn sm soft" style="margin-top:8px" onclick={() => { ui.tab = 'lists'; ui.listTab = 'pk'; }}>打開行李清單 ›</button>
    </div>
    {#if FLIGHT_NOTES[DAYS[0]]}<div class="card flat"><div class="label">第一天</div><p class="s">{FLIGHT_NOTES[DAYS[0]]}</p></div>{/if}
  {/if}

  {#if !before}
    <button class="card tile lnk wide" onclick={() => (ui.tab = 'ledger')}>
      <div class="label">💰 目前花費</div>
      <div class="m num"><b>NT${Math.round(c.total).toLocaleString()}</b></div>
      <div class="xs muted">{Mo.settleText(app.R, c).text} ›</div>
    </button>
  {/if}
</section>

<style>
  .scene { display: flex; flex-direction: column; align-items: stretch; gap: var(--s2); overflow: hidden; background: linear-gradient(165deg, color-mix(in srgb, var(--sky2) 70%, var(--card)), var(--card) 85%); }
  .sc-txt { flex: 1; min-width: 0; }
  .sc-txt p { margin: var(--s1) 0 0; }
  .sc-art { display: flex; justify-content: center; margin-bottom: -6px; }
  @media (min-width: 520px) { .scene { flex-direction: row; align-items: center; } }
  .next .nm { margin: var(--s2) 0 var(--s1); word-break: break-word; }
  .next p { margin: 0; }
  .acts { margin-top: var(--s3); }
  .t { width: 48px; font-weight: 800; color: var(--muted); font-size: var(--f-xs); }
  .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s3); }
  .tile { display: flex; flex-direction: column; gap: 2px; text-align: left; text-decoration: none; color: inherit; font: inherit; min-height: 96px; }
  .tile.wide { width: 100%; }
  .lnk { cursor: pointer; }
  .ell2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .bar { height: 14px; border-radius: 999px; background: var(--card); border: var(--bw) solid var(--edge); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--green); border-radius: 999px; }
</style>
