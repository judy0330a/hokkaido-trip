<!-- 雪山風景：顏色全部吃配色變數，換配色時風景跟著換色。 -->
<svg class="land" viewBox="0 0 400 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs><linearGradient id="lsky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--sky1)"/><stop offset="1" stop-color="var(--sky2)"/></linearGradient></defs>
  <rect width="400" height="100" fill="url(#lsky)"/>
  <circle cx="168" cy="24" r="10" fill="var(--mustard)" stroke="var(--edge)" stroke-width="1.5" opacity=".95"/>
  <path d="M150 100 L205 44 L232 70 L262 36 L330 100Z" fill="var(--mtn)" stroke="var(--edge)" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M205 44 L190 60 L200 57 L208 63 L216 55Z M262 36 L248 52 L258 49 L265 56 L275 48Z" fill="var(--snow)" stroke="var(--edge)" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M0 100 V84 Q100 70 200 84 T400 80 V100Z" fill="var(--snow)" stroke="var(--edge)" stroke-width="1.8"/>
  <g fill="var(--green)" stroke="var(--edge)" stroke-width="1.4" stroke-linejoin="round">
    <path d="M350 92 l9-24 9 24z"/><path d="M366 94 l7-18 7 18z"/><path d="M336 95 l6-15 6 15z"/>
  </g>
  <g fill="var(--snow)" opacity=".9">
    <circle cx="40" cy="20" r="1.8"/><circle cx="92" cy="42" r="1.5"/><circle cx="130" cy="14" r="1.6"/><circle cx="176" cy="30" r="1.3"/>
    <circle cx="290" cy="58" r="1.5"/><circle cx="372" cy="40" r="1.7"/><circle cx="60" cy="58" r="1.3"/><circle cx="236" cy="18" r="1.4"/>
  </g>
</svg>
<style>.land { position: absolute; inset: 0; width: 100%; height: 100%; display: block; z-index: -1; }</style>
