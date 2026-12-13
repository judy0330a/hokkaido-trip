<script>
  import Icon from './Icon.svelte';
  // bottom sheet on phones, centred dialog on wide screens; follows the on-screen keyboard
  let { open = $bindable(false), title = '', onclose, children, footer } = $props();
  let dlg = $state();
  let kb = $state(0);
  $effect(() => {
    if (!dlg) return;
    if (open && !dlg.open) { dlg.showModal(); document.documentElement.classList.add('modal'); }
    if (!open && dlg.open) dlg.close();
  });
  $effect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const fit = () => { kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)); };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  });
  function closed() { open = false; document.documentElement.classList.remove('modal'); onclose && onclose(); }
  function focusin(e) { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) setTimeout(() => { try { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {} }, 300); }
</script>
<dialog bind:this={dlg} onclose={closed} onfocusin={focusin} style="--kb:{kb}px" aria-label={title}
  onclick={e => { if (e.target === dlg) open = false; }}>
  <div class="sh">
    <div class="hd"><h2 class="m">{title}</h2><button class="icon-btn ghost" aria-label="關閉" onclick={() => (open = false)}><Icon name="close" size={22} /></button></div>
    <div class="bd">{@render children?.()}</div>
    {#if footer}<div class="ft">{@render footer()}</div>{/if}
  </div>
</dialog>
<style>
  dialog {
    padding: 0; border: 0; background: transparent; color: var(--ink); max-width: 100vw; max-height: 100vh;
    width: 100%; margin: 0; position: fixed; inset: auto 0 var(--kb) 0;
  }
  dialog::backdrop { background: rgba(31, 26, 23, .45); }
  .sh {
    background: var(--card); border-radius: 20px 20px 0 0; border: var(--bw) solid var(--edge); border-bottom: 0;
    max-height: calc(100dvh - var(--kb) - 16px); display: flex; flex-direction: column; animation: up .22s ease-out;
    padding-bottom: env(safe-area-inset-bottom);
  }
  .hd { display: flex; align-items: center; justify-content: space-between; padding: var(--s2) var(--s2) 0 var(--s4); }
  .bd { overflow-y: auto; overscroll-behavior: contain; padding: 0 var(--s4) var(--s4); }
  .ft { padding: var(--s3) var(--s4) var(--s4); border-top: 1.5px dashed var(--line); display: flex; gap: var(--s2); align-items: center; }
  @media (min-width: 700px) {
    dialog { inset: 0; margin: auto; width: 560px; height: fit-content; }
    .sh { border-radius: 20px; border: var(--bw) solid var(--edge); box-shadow: 5px 5px 0 var(--sh); max-height: 86vh; }
  }
  @keyframes up { from { transform: translateY(24px); opacity: .6; } }
</style>
