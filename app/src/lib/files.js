/* 下載與讀取檔案 */
export function download(blob, name) {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}
export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const pickFile = accept => new Promise(res => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
  i.onchange = () => res(i.files && i.files[0] ? i.files[0] : null); i.click();
});
export async function copy(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (_) {
    try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch (_) { return false; }
  }
}
export const inviteLink = (u, c) => location.origin + location.pathname + '#sync=' + encodeURIComponent(btoa(JSON.stringify({ u, c })));
export function readInvite() {
  const m = location.hash.match(/sync=([^&]+)/); if (!m) return null;
  try { const j = JSON.parse(atob(decodeURIComponent(m[1]))); history.replaceState(null, '', location.pathname + location.search); return j && j.u && j.c ? { u: j.u, c: j.c } : null; } catch (_) { return null; }
}
