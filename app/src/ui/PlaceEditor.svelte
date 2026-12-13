<script>
  import Icon from './Icon.svelte';
  import { app, act, ask, toast } from '../lib/store.svelte.js';
  import * as Mo from '../lib/model.js';
  import { DAYS } from '../lib/base.js';
  import Sheet from './Sheet.svelte';
  // target: null (closed) | {id?, preset?}
  let { target = $bindable(null) } = $props();
  let open = $state(false), f = $state({}), before = null, err = $state('');
  const FIELDS = ['name', 'type', 'date', 'tm', 'area', 'tr', 'map', 'note', 'cost'];
  $effect(() => {
    if (!target) { open = false; return; }
    const p = target.id ? Mo.places(app.R).find(x => String(x.id) === String(target.id)) : null;
    const src = p || { name: '', type: '景點', date: '', tm: '', area: '', tr: '', map: '', note: '', cost: null, ...(target.preset || {}) };
    before = Object.fromEntries(FIELDS.map(k => [k, src[k] ?? (k === 'cost' ? null : '')]));
    f = { ...before, tm: Mo.tk(before.tm), cost: before.cost ?? '' };
    err = ''; open = true;
  });
  const types = $derived([...new Set([...Mo.spotTypes(app.R), '溫泉', '交通', f.type].filter(Boolean))]);
  function save() {
    const name = String(f.name || '').trim();
    if (!name) { err = '請填名稱'; return; }
    const o = { ...f, name, tm: f.tm || '', cost: f.cost === '' || f.cost == null ? null : Number(f.cost) || null };
    if (before && Mo.tk(before.tm) === o.tm) o.tm = before.tm; // keep "16:00–18:00" style ranges when the time was not touched
    if (o.area && !Mo.areas(app.R).includes(o.area)) act.writeRaw([['area/' + o.area, { n: o.area, o: Mo.areas(app.R).length }]]);
    act.savePlace(target.id, o, target.id ? before : null);
    toast(target.id ? '已儲存' : '已新增「' + name + '」');
    target = null;
  }
  async function del() {
    const a = await ask('刪除這個項目？', `<p>「${(f.name || '').replace(/[<>&]/g, '')}」會從行程和景點中刪除。</p><p class="muted">刪除後 5 秒內可以按「復原」。</p>`, [['ok', '確定刪除', 1], ['no', '取消']]);
    if (a === 'ok') { const id = target.id; target = null; act.deletePlace(id); }
  }
</script>
<Sheet bind:open title={target?.id ? '編輯行程' : '新增行程'} onclose={() => (target = null)}>
  <label class="field"><span>名稱＊</span><input bind:value={f.name} autocomplete="off" data-f="name"></label>
  {#if err}<p class="xs" style="color:var(--accent);margin:4px 0 0">{err}</p>{/if}
  <div class="two">
    <label class="field"><span>日期</span><select bind:value={f.date} data-f="date">
      <option value="">不排日期（收藏）</option>
      {#each DAYS as d}<option value={d}>{Mo.fmtDate(d)}（{Mo.weekday(d)}）</option>{/each}
    </select></label>
    <label class="field"><span>時間</span><input type="time" bind:value={f.tm} data-f="tm"></label>
  </div>
  <div class="two">
    <label class="field"><span>分類</span><select bind:value={f.type} data-f="type">{#each types as t}<option>{t}</option>{/each}</select></label>
    <label class="field"><span>地區</span><input bind:value={f.area} list="areas" autocomplete="off" data-f="area"></label>
  </div>
  <datalist id="areas">{#each Mo.areas(app.R) as a}<option value={a}></option>{/each}</datalist>
  <label class="field"><span>交通方式</span><input bind:value={f.tr} placeholder="例如：JR 快速 40 分" data-f="tr"></label>
  <label class="field"><span>導航目的地（Google 地圖連結、地址或名稱，可留白）</span><input bind:value={f.map} inputmode="url" autocapitalize="off" placeholder="留白＝用名稱＋地區搜尋" data-f="map"></label>
  <label class="field"><span>備註</span><textarea bind:value={f.note} rows="2" data-f="note"></textarea></label>
  <label class="field"><span>預估費用（¥）</span><input type="number" inputmode="decimal" bind:value={f.cost} data-f="cost"></label>
  {#if target?.id && f.date && before?.date}
    <button class="btn ghost sm" style="margin-top:12px" onclick={() => { const id = target.id; target = null; act.unschedule(id); }}>從行程移除（保留在景點收藏）</button>
  {/if}
  {#snippet footer()}
    <button class="btn pri grow" onclick={save} data-save>儲存</button>
    <button class="btn" onclick={() => (target = null)}>取消</button>
    {#if target?.id}<button class="icon-btn danger" aria-label="刪除這個項目" onclick={del} data-del><Icon name="trash" size={22} /></button>{/if}
  {/snippet}
</Sheet>
