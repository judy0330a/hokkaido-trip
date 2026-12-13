<script>
  import Icon from './Icon.svelte';
  import { app, act, toast } from '../lib/store.svelte.js';
  import { applyPlan } from '../lib/excel.js';
  import Sheet from './Sheet.svelte';
  let { preview = $bindable(null) } = $props();
  let open = $state(false), ok = $state(new Set());
  $effect(() => { open = !!preview; ok = new Set(); });
  const P = $derived(preview?.P);
  const tot = $derived(P ? P.sheets.reduce((a, s) => ({ add: a.add + s.add, upd: a.upd + s.upd }), { add: 0, upd: 0 }) : { add: 0, upd: 0 });
  const n = $derived(tot.add + tot.upd + ok.size);
  function toggle(i) { const s = new Set(ok); s.has(i) ? s.delete(i) : s.add(i); ok = s; }
  function go() {
    const before = { ...app.R };
    let ch; try { ch = applyPlan(P, before, ok); } catch (e) { toast(e.message); return; }
    localStorage.setItem('hk3-preimport', JSON.stringify({ t: new Date().toISOString(), recs: before }));
    act.writeRaw(ch);
    preview = null;
    toast(`已匯入 ${ch.length} 項變更`, '復原這次匯入', () => { act.replaceAll(before); toast('已復原，回到匯入前'); }, 10);
  }
</script>
<Sheet bind:open title="匯入預覽" onclose={() => (preview = null)}>
  {#if P}
    <p class="xs muted">{preview.name}</p>
    <table class="st">
      <thead><tr><th>工作表</th><th>新增</th><th>修改</th><th>相同</th><th>錯誤</th></tr></thead>
      <tbody>{#each P.sheets as s}<tr><td>{s.name}</td><td>{s.add}</td><td>{s.upd}</td><td>{s.same}</td><td class:bad={s.err}>{s.err}</td></tr>{/each}</tbody>
    </table>
    {#if P.err.length}
      <div class="card flat errbox"><b><Icon name="warn" size={18} /> 有 {P.err.length} 個錯誤，這份檔案不會匯入。</b>
        <ul>{#each P.err.slice(0, 30) as e}<li>{e}</li>{/each}</ul>{#if P.err.length > 30}<small>還有 {P.err.length - 30} 個…</small>{/if}</div>
    {/if}
    {#if P.dups.length && !P.err.length}
      <p class="s"><b>可能重複</b>（勾選才會新增）</p>
      {#each P.dups as d, i}
        <label class="row dup"><input type="checkbox" checked={ok.has(i)} onchange={() => toggle(i)}><span class="grow"><b>{d.name}</b><br><span class="xs muted">{d.sh} 第 {d.no} 列 · {d.msg}</span></span></label>
      {/each}
    {/if}
    {#each P.rows.filter(r => r.kind === 'upd') as r}
      <details class="xs"><summary>修改：{r.name}（{r.sh} 第 {r.no} 列）</summary>{#each r.diff as [f, a, b]}<div>{f}：{a} → <b>{b}</b></div>{/each}</details>
    {/each}
    <p class="xs muted">確認後才會寫入。不會刪除 Excel 沒列出的資料；空白欄位＝不修改。匯入前會自動備份，之後也可以「復原這次匯入」。</p>
  {/if}
  {#snippet footer()}
    <button class="btn pri grow" disabled={!P || P.err.length > 0 || !n} onclick={go} data-testid="import-ok">
      {P && P.err.length ? '有錯誤，無法匯入' : n ? `確認匯入（新增 ${tot.add + ok.size}、修改 ${tot.upd}）` : '沒有需要匯入的變更'}
    </button>
    <button class="btn" onclick={() => { preview = null; toast('已取消匯入，資料沒有任何變更'); }}>取消</button>
  {/snippet}
</Sheet>
<style>
  .st { width: 100%; border-collapse: collapse; font-size: var(--f-xs); margin: var(--s2) 0; }
  .st th, .st td { border-bottom: 1px solid var(--line); padding: 6px 4px; text-align: center; }
  .st td:first-child, .st th:first-child { text-align: left; }
  .bad { color: var(--accent); font-weight: 800; }
  .errbox { background: var(--accent-soft); border-color: var(--accent); color: var(--ink); margin: var(--s2) 0; }
  .errbox ul { padding-left: 18px; margin: 6px 0 0; font-size: var(--f-xs); }
  .dup { padding: 6px 0; align-items: flex-start; } .dup input { width: 22px; height: 22px; margin-top: 2px; }
  details { margin: 4px 0; }
</style>
