<script>
  import Icon from './Icon.svelte';
  import { app } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import PlaceRow from './PlaceRow.svelte';
  let { onedit } = $props();
  let filter = $state('全部'), q = $state(''), onlyFav = $state(false);
  const types = $derived(['全部', ...Mo.spotTypes(app.R)]);
  const list = $derived(Mo.places(app.R).filter(p => {
    if (p.type === '交通') return false;
    if (filter !== '全部' && Mo.t4(p.type) !== filter && p.type !== filter) return false;
    if (onlyFav && !Mo.isFav(app.R, p.id)) return false;
    const s = q.trim().toLowerCase();
    return !s || [p.name, p.area, p.note, p.type].join(' ').toLowerCase().includes(s);
  }).sort((a, b) => (a.date ? 0 : -1) - (b.date ? 0 : -1) || String(a.date).localeCompare(String(b.date))));
</script>
<div class="stack" style="margin-top:12px">
  <div class="row">
    <input class="input grow" type="search" placeholder="搜尋地點、地區或備註" bind:value={q} aria-label="搜尋">
    <button class="btn pri" onclick={() => onedit({ preset: { date: '' } })}>＋ 新增</button>
  </div>
  <div class="chips">
    <button class="chip" aria-pressed={onlyFav} onclick={() => (onlyFav = !onlyFav)}><Icon name="star" size={16} /> 收藏</button>
    {#each types as t}<button class="chip" aria-pressed={filter === t} onclick={() => (filter = t)}>{t}</button>{/each}
  </div>
  <p class="xs muted">{list.length} 個地點 · 「收藏」＝還沒排進行程</p>
  <div class="list">
    {#each list as p (p.id)}
      <PlaceRow {p} showDate onedit={x => onedit({ id: x.id })} />
    {:else}<div class="empty">找不到符合的地點</div>{/each}
  </div>
</div>
