<script>
  import { ui } from '../lib/store.svelte.js';
  import Spots from './Spots.svelte';
  import Stays from './Stays.svelte';
  import PlaceEditor from './PlaceEditor.svelte';
  import Icon from './Icon.svelte';
  let edit = $state(null);
  if (ui.planView !== 'stays') ui.planView = 'spots';
</script>
<h2 class="l pt">把想去的地方先收好</h2>
<div class="seg" role="group" aria-label="切換">
  <button aria-pressed={ui.planView !== 'stays'} onclick={() => (ui.planView = 'spots')}><Icon name="star" size={18} /> 景點收藏</button>
  <button aria-pressed={ui.planView === 'stays'} onclick={() => (ui.planView = 'stays')}><Icon name="bed" size={18} /> 住宿</button>
</div>
{#if ui.planView === 'stays'}<Stays />{:else}<Spots onedit={x => (edit = x)} />{/if}
<PlaceEditor bind:target={edit} />
<style>.pt { margin: var(--s2) 0 var(--s3); font-weight: 700; } .seg button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }</style>
