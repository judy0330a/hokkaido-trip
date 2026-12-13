<script>
  // character animation strips (frames side by side), from the old version's art
  const M = { hurry: [360, 159, 8, 0.8], shop: [360, 118, 8, 1.2], onsen: [360, 117, 8, 1.9], sleep: [359, 128, 2, 2.6], eat: [360, 113, 8, 1.6], photo: [360, 148, 8, 1.8], wake: [360, 128, 2, 2.0] };
  let { name = 'photo', height = 96 } = $props();
  const m = $derived(M[name] || M.photo);
</script>
<span class="sprite" style="height:{height}px;width:{(height * m[0] / m[1]).toFixed(1)}px" aria-hidden="true">
  <img src="./img/{name}.webp" alt="" decoding="async" draggable="false"
    style="width:{m[2] * 100}%;animation:spr {m[3]}s steps({m[2]}) infinite">
</span>
