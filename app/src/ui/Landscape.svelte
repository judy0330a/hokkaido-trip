<!-- 雪山風景：顏色全部吃配色變數，換配色時風景跟著換色。下方留一條雪地給豬豬山羊跑。 -->
<svg class="land" viewBox="0 0 400 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <linearGradient id="lsky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--sky1)"/><stop offset=".85" stop-color="var(--sky2)"/></linearGradient>
  </defs>
  <rect width="400" height="170" fill="url(#lsky)"/>
  <g fill="var(--snow)" opacity=".9">
    <path d="M232 40a10 10 0 0 1 18-6 9 9 0 0 1 16 6h2a6 6 0 0 1 0 12h-36a6 6 0 0 1 0-12z"/>
    <path d="M318 22a7 7 0 0 1 13-4 6 6 0 0 1 11 4h1a4 4 0 0 1 0 8h-25a4 4 0 0 1 0-8z"/>
  </g>
  <circle cx="372" cy="58" r="11" fill="var(--mustard)" stroke="var(--edge)" stroke-width="1.5"/>
  <!-- 遠山 -->
  <path d="M150 134 L214 70 L240 96 L282 52 L350 112 L372 98 L410 134Z" fill="color-mix(in srgb, var(--mtn) 70%, var(--sky2))" stroke="var(--edge)" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M282 52 L266 70 L276 67 L284 74 L294 64Z M214 70 L201 84 L210 81 L217 87 L225 80Z" fill="var(--snow)" stroke="var(--edge)" stroke-width="1.3" stroke-linejoin="round"/>
  <!-- 近山 -->
  <path d="M196 140 L250 92 L278 118 L300 100 L352 140Z" fill="var(--mtn)" stroke="var(--edge)" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M250 92 L238 104 L247 102 L253 108 L261 100Z" fill="var(--snow)" stroke="var(--edge)" stroke-width="1.3" stroke-linejoin="round"/>
  <!-- 松樹 -->
  <g fill="var(--green)" stroke="var(--edge)" stroke-width="1.3" stroke-linejoin="round">
    <path d="M356 136 l10-30 10 30z"/><path d="M374 138 l8-22 8 22z"/><path d="M182 138 l7-20 7 20z"/><path d="M342 138 l6-16 6 16z"/>
  </g>
  <!-- 雪地（角色在這裡跑） -->
  <path d="M0 170 V136 Q90 122 190 134 T400 128 V170Z" fill="var(--snow)" stroke="var(--edge)" stroke-width="1.6"/>
  <g fill="var(--snow)" opacity=".95">
    <circle cx="30" cy="22" r="1.8"/><circle cx="96" cy="14" r="1.5"/><circle cx="150" cy="40" r="1.6"/><circle cx="196" cy="20" r="1.3"/>
    <circle cx="300" cy="84" r="1.5"/><circle cx="388" cy="86" r="1.7"/><circle cx="120" cy="90" r="1.3"/><circle cx="214" cy="48" r="1.4"/><circle cx="60" cy="104" r="1.4"/>
  </g>
</svg>
<style>.land { position: absolute; inset: 0; width: 100%; height: 100%; display: block; z-index: -1; }</style>
