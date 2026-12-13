<script>
  import { app, act } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import Icon from './Icon.svelte';
  let { date } = $props();
  let text = $state(''), focused = $state(false), st = $state(''), t = 0, shownFor = '';
  // follow the saved note (e.g. from the other phone) except while typing in it
  $effect(() => { const v = Mo.dayNote(app.R, date); if (!focused || shownFor !== date) { text = v; shownFor = date; } });
  function input() { st = '…'; clearTimeout(t); t = setTimeout(save, 600); }
  function save() { clearTimeout(t); if (text !== Mo.dayNote(app.R, date)) act.setDayNote(date, text.trim() ? text : ''); st = '已儲存'; setTimeout(() => { if (st === '已儲存') st = ''; }, 1500); }
</script>
<label class="card dash note">
  <span class="row"><span class="label grow"><Icon name="note" size={18} /> 今日備忘</span><small class="xs muted" aria-live="polite">{st}</small></span>
  <textarea class="input" rows="2" placeholder="今天要記得的事…（自動儲存）" bind:value={text} oninput={input}
    onfocus={() => (focused = true)} onblur={() => { focused = false; save(); }} data-testid="daynote"></textarea>
</label>
<style>
  .note { display: block; }
  .note textarea { min-height: 64px; margin-top: var(--s2); background: var(--paper); }
</style>
