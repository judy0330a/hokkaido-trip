<script>
  import { ui } from '../lib/store.svelte.js';
  import Sheet from './Sheet.svelte';
  let open = $state(false);
  $effect(() => { open = !!ui.dialog; });
  function answer(v) { const d = ui.dialog; ui.dialog = null; open = false; d && d.res(v); }
</script>
<Sheet bind:open title={ui.dialog?.title || ''} onclose={() => { if (ui.dialog) answer('no'); }}>
  <div class="txt">{@html ui.dialog?.html || ''}</div>
  {#snippet footer()}
    {#each ui.dialog?.buttons || [] as [v, l, pri]}
      <button class="btn {pri ? 'pri grow' : ''}" data-ask={v} onclick={() => answer(v)}>{l}</button>
    {/each}
  {/snippet}
</Sheet>
<style>.txt :global(p) { margin: var(--s2) 0; }</style>
