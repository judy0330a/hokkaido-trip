<script>
  // 行程頁最上面：「下一個」卡片，角色場景跟著時段換（沿用原本網站）。
  import { app, ui, act } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { DAYS, DAYLABEL, navOf } from '../lib/base.js';
  import { jpNow, until } from '../lib/time.js';
  import Sprite from './Sprite.svelte';
  import Icon from './Icon.svelte';

  // ?now=2026-12-20T14:30 lets you preview any moment of the trip
  const fake = new URLSearchParams(location.search).get('now');
  const nowFn = () => (fake ? (() => { const [d, t] = fake.split('T'); const [h, m] = (t || '12:00').split(':'); return { date: d, min: +h * 60 + +m }; })() : jpNow());
  let now = $state(nowFn());
  $effect(() => { const t = setInterval(() => { now = nowFn(); }, 30000); return () => clearInterval(t); });

  const all = $derived(Mo.places(app.R));
  const inTrip = $derived(DAYS.includes(now.date));
  const before = $derived(now.date < DAYS[0]);
  const date = $derived(inTrip ? now.date : before ? DAYS[0] : DAYS[DAYS.length - 1]);
  const items = $derived(Mo.daySpots(app.R, date, all));
  const daysLeft = $derived(Math.round((new Date(DAYS[0] + 'T00:00:00') - new Date(now.date + 'T00:00:00')) / 864e5));
  const timed = $derived(items.map(p => ({ p, m: Mo.t2m(p.tm) })));
  const next = $derived(inTrip ? timed.find(x => x.m != null && x.m > now.min && !Mo.isDone(app.R, x.p.id)) : timed[0]);
  const current = $derived.by(() => {
    if (!inTrip) return null;
    let c = null; for (const x of timed) if (x.m != null && x.m <= now.min && now.min - x.m < 180 && !Mo.isDone(app.R, x.p.id)) c = x;
    return c;
  });
  const focus = $derived(current || next);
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
  const sceneText = $derived({ sleep: ['晚安，明天繼續冒險！', '蓋好棉被，好好睡一覺。'], wake: ['起床囉！', '今天要去哪裡呢？'], hurry: inTrip ? ['出發囉！', '跟緊不要走散～'] : ['準備出發去北海道！', '行李整理好了嗎？'], eat: ['吃飯時間到！', '吃飽飽再出發。'], shop: ['買買買～', '記得記帳喔！'], onsen: inTrip ? ['泡個溫泉', '今天辛苦啦。'] : ['旅程結束', '歡迎回家！'], photo: ['下一站去哪裡？', '拍張照留念吧。'] }[scene]);
  function goDay() { ui.day = date; }
</script>

<div class="card nextc" data-testid="next">
  <div class="head">
    {#if inTrip && focus}
      <span class="tag {current ? 'accent' : 'mustard'}">{current ? '進行中' : '下一個'}</span>
      <b class="tmx num">{focus.p.tm ? Mo.tk(focus.p.tm) : ''}</b>
      <span class="grow ell s">{focus.p.name}</span>
    {:else if inTrip}
      <span class="tag green">完成</span><span class="s">今天的行程都完成了！</span>
    {:else if before}
      <span class="s">{Mo.fmtDate(DAYS[0])} 出發 ·</span><b class="l num">還有 {daysLeft} 天</b>
    {:else}
      <span class="s">旅程結束，歡迎回家！</span>
    {/if}
  </div>
  <div class="body">
    <div class="art"><Sprite name={scene} height={78} /></div>
    <div class="txt">
      <b class="m">{sceneText[0]}</b>
      <span class="xs muted">{sceneText[1]}</span>
      {#if inTrip && focus && !current && focus.m != null}<span class="xs muted">{until(focus.m - now.min)}</span>{/if}
    </div>
  </div>
  {#if inTrip && focus}
    <div class="row acts">
      {#if navOf(focus.p)}<a class="btn pri sm grow" href={navOf(focus.p)} target="_blank" rel="noopener"><Icon name="pin" size={18} />導航</a>{/if}
      <button class="btn sm grow" onclick={() => act.toggleDone(focus.p.id)}><Icon name="check" size={18} />完成</button>
    </div>
  {:else if inTrip}
    <p class="xs muted" style="margin:8px 0 0">{DAYLABEL[DAYS.indexOf(date)]}</p>
  {/if}
</div>

<style>
  .head { display: flex; align-items: center; gap: var(--s2); min-width: 0; }
  .tmx { color: var(--accent); }
  .body { display: flex; align-items: center; gap: var(--s3); margin-top: var(--s3); }
  .art { flex: none; width: 46%; max-width: 200px; border-radius: 16px; overflow: hidden; display: flex; justify-content: center; align-items: flex-end; padding-top: 6px;
    background: linear-gradient(180deg, color-mix(in srgb, var(--sky1) 45%, var(--card)), color-mix(in srgb, var(--sky2) 80%, var(--card))); border: var(--bw) solid var(--edge); }
  .txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .acts { margin-top: var(--s3); }
</style>
