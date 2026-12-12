<script>
  import { ui } from '../lib/store.svelte.js';
</script>
{#if ui.toast}
  {#key ui.toast.id}
    <div class="toast" role="status">
      <span class="grow">{ui.toast.msg}</span>
      {#if ui.toast.action}
        <button class="btn sm" onclick={() => { const f = ui.toast.fn; ui.toast = null; f && f(); }}>{ui.toast.action}</button>
      {/if}
    </div>
  {/key}
{/if}
<style>
  .toast {
    position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(84px + env(safe-area-inset-bottom)); z-index: 60;
    width: min(560px, calc(100% - 24px)); display: flex; align-items: center; gap: var(--s3);
    background: var(--ink); color: var(--paper); border-radius: var(--r-ctl); padding: var(--s2) var(--s2) var(--s2) var(--s4);
    border: var(--bw) solid var(--edge); box-shadow: var(--sticker); font-weight: 700; min-height: 56px; animation: up .2s ease-out;
  }
  .toast .btn { background: var(--mustard); color: var(--on-hi); }
  @keyframes up { from { opacity: 0; transform: translate(-50%, 8px); } }
</style>
