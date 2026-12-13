<script>
  // 自己畫的圖示（不用系統 emoji）：圓角粗線＋兩色填色，顏色跟著配色走。
  // a = 蜜桃（主色淡）、b = 天空藍、c = 奶油黃、g = 松綠、w = 卡片白
  const A = 'var(--ic-a)', B = 'var(--ic-b)', C = 'var(--ic-c)', G = 'var(--ic-g)', W = 'var(--card)';
  const P = {
    pin: `<path d="M12 21s-6.2-5.6-6.2-10.6a6.2 6.2 0 0 1 12.4 0C18.2 15.4 12 21 12 21z" fill="${A}"/><circle cx="12" cy="10.4" r="2.3" fill="${W}"/>`,
    pencil: `<path d="M5 19.2l.9-4.1 9.6-9.6a2.2 2.2 0 0 1 3.1 3.1L9 18.3z" fill="${C}"/><path d="M14.2 6.8l3 3M5.9 15.1l3.1 3.2"/><path d="M5 19.2l.9-4.1 3.1 3.2z" fill="${A}"/>`,
    note: `<rect x="5" y="4.5" width="14" height="16" rx="2.6" fill="${W}"/><path d="M5 9V7.1a2.6 2.6 0 0 1 2.6-2.6h8.8A2.6 2.6 0 0 1 19 7.1V9z" fill="${A}"/><path d="M8.5 12.6h7M8.5 16h4.6M9 3v3M15 3v3"/>`,
    calendar: `<rect x="4" y="5.5" width="16" height="14.5" rx="2.6" fill="${W}"/><path d="M4 10.2V8.1a2.6 2.6 0 0 1 2.6-2.6h10.8A2.6 2.6 0 0 1 20 8.1v2.1z" fill="${A}"/><path d="M8.5 3.6v3.6M15.5 3.6v3.6"/><circle cx="9" cy="14.4" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="14.4" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="14.4" r="1" fill="currentColor" stroke="none"/>`,
    star: `<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7.9-5.6-4-3.9 5.6-.8z" fill="${C}"/>`,
    starOff: `<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7.9-5.6-4-3.9 5.6-.8z" fill="${W}"/>`,
    bed: `<path d="M3.5 7v12M20.5 19v-4.5a2.5 2.5 0 0 0-2.5-2.5H3.5"/><rect x="5.2" y="9" width="4.8" height="3" rx="1.5" fill="${B}"/><path d="M3.5 12h17v4h-17z" fill="${A}"/>`,
    plane: `<path d="M10.6 13.4L4 11.2l1.4-1.4 7.4.6 3.6-3.6a1.9 1.9 0 0 1 2.7 2.7l-3.6 3.6.6 7.4-1.4 1.4-2.2-6.6-3.1 3.1.3 2.3-1.1 1.1-1.5-3-3-1.5 1.1-1.1 2.3.3z" fill="${B}"/>`,
    train: `<rect x="6" y="3.8" width="12" height="13.4" rx="3.4" fill="${B}"/><rect x="8.2" y="6.4" width="7.6" height="4.4" rx="1.2" fill="${W}"/><circle cx="9.3" cy="14" r=".9" fill="currentColor" stroke="none"/><circle cx="14.7" cy="14" r=".9" fill="currentColor" stroke="none"/><path d="M8.6 17.2L6.8 20.4M15.4 17.2l1.8 3.2"/>`,
    check: `<path d="M5.6 12.6l4.2 4.2 8.6-9.4" stroke-width="2.4"/>`,
    plus: `<path d="M12 5.5v13M5.5 12h13" stroke-width="2.4"/>`,
    trash: `<path d="M4.5 7h15M9.5 7V5.2c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2V7"/><path d="M6.2 7l.9 11.6c.1 1 .9 1.7 1.9 1.7h6c1 0 1.8-.7 1.9-1.7L17.8 7z" fill="${A}"/><path d="M10.2 10.8v5.6M13.8 10.8v5.6"/>`,
    gear: `<path d="M12 2.8l1.6 2.3 2.8-.5.7 2.7 2.5 1.3-1 2.6 1 2.6-2.5 1.3-.7 2.7-2.8-.5L12 21.2l-1.6-2.3-2.8.5-.7-2.7-2.5-1.3 1-2.6-1-2.6 2.5-1.3.7-2.7 2.8.5z" fill="${C}"/><circle cx="12" cy="12" r="3" fill="${W}"/>`,
    moon: `<path d="M19.4 14.6A7.6 7.6 0 0 1 9.4 4.6a7.6 7.6 0 1 0 10 10z" fill="${C}"/><path d="M16.5 4.5v2.4M15.3 5.7h2.4" />`,
    sun: `<circle cx="12" cy="12" r="4.2" fill="${C}"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5l1.5 1.5M17 17l1.5 1.5M5.5 18.5L7 17M17 7l1.5-1.5"/>`,
    sunset: `<path d="M6.5 16a5.5 5.5 0 0 1 11 0z" fill="${A}"/><path d="M3 16h18M7 19.5h10M12 4.5v3M5.4 8.4l1.7 1.7M18.6 8.4l-1.7 1.7"/>`,
    cloud: `<path d="M7.2 18.5a4 4 0 0 1-.4-8 5.4 5.4 0 0 1 10.4-1.2 4.6 4.6 0 0 1 .3 9.2z" fill="${B}"/>`,
    phone: `<rect x="7" y="3" width="10" height="18" rx="2.6" fill="${B}"/><rect x="8.8" y="5.8" width="6.4" height="10.6" rx="1" fill="${W}"/><path d="M11 18.6h2"/>`,
    download: `<path d="M4.5 15v2.6a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15" fill="none"/><path d="M12 4v10.5M7.8 10.4L12 14.6l4.2-4.2"/><path d="M4.5 15h15v2.6a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z" fill="${B}"/>`,
    upload: `<path d="M4.5 15h15v2.6a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z" fill="${A}"/><path d="M12 14.5V4M7.8 8.2L12 4l4.2 4.2"/>`,
    sheet: `<rect x="4.5" y="3.5" width="15" height="17" rx="2.4" fill="${W}"/><path d="M4.5 8.5V5.9a2.4 2.4 0 0 1 2.4-2.4h10.2a2.4 2.4 0 0 1 2.4 2.4v2.6z" fill="${G}"/><path d="M4.5 13.5h15M10 8.5v12"/>`,
    search: `<circle cx="10.5" cy="10.5" r="5.8" fill="${B}"/><path d="M15 15l4.8 4.8" stroke-width="2.4"/>`,
    up: `<path d="M6.5 14.5L12 9l5.5 5.5" stroke-width="2.2"/>`,
    down: `<path d="M6.5 9.5L12 15l5.5-5.5" stroke-width="2.2"/>`,
    back: `<path d="M14.5 5.5L8 12l6.5 6.5" stroke-width="2.4"/>`,
    close: `<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke-width="2.2"/>`,
    hourglass: `<path d="M6.5 3.5h11M6.5 20.5h11"/><path d="M7.5 3.5c0 4.5 4.5 5.6 4.5 8.5s-4.5 4-4.5 8.5h9c0-4.5-4.5-5.6-4.5-8.5s4.5-4 4.5-8.5z" fill="${C}"/>`,
    suitcase: `<rect x="4" y="7" width="16" height="12.5" rx="2.6" fill="${A}"/><path d="M9 7V5.4c0-.8.6-1.4 1.4-1.4h3.2c.8 0 1.4.6 1.4 1.4V7M9 7v12.5M15 7v12.5"/>`,
    bag: `<path d="M5 8.5h14l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H7.8A1.8 1.8 0 0 1 6 19.1z" fill="${C}"/><path d="M9 10.5V7.5a3 3 0 0 1 6 0v3"/>`,
    checklist: `<rect x="4.5" y="3.5" width="15" height="17" rx="2.6" fill="${B}"/><path d="M7.8 9l1.3 1.3 2.3-2.6M7.8 15l1.3 1.3 2.3-2.6M13.6 9.3h3M13.6 15.3h3"/>`,
    wallet: `<path d="M4 8.2a2.2 2.2 0 0 1 2.2-2.2h11.6A2.2 2.2 0 0 1 20 8.2v9.6a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 17.8z" fill="${C}"/><path d="M15 11.2h5v4h-5a2 2 0 0 1 0-4z" fill="${W}"/><path d="M6.5 6l8.8-2.4c.8-.2 1.6.3 1.7 1.1L17.3 6"/>`,
    map: `<path d="M3.8 6.4l5.2-2 6 2 5.2-2v13.2l-5.2 2-6-2-5.2 2z" fill="${B}"/><path d="M9 4.4v13.2M15 6.4v13.2"/>`,
    warn: `<path d="M12 4l9 15.5H3z" fill="${C}"/><path d="M12 10v4.3"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>`,
    sparkle: `<path d="M12 3.5c.8 4.3 2.2 5.7 6.5 6.5-4.3.8-5.7 2.2-6.5 6.5-.8-4.3-2.2-5.7-6.5-6.5 4.3-.8 5.7-2.2 6.5-6.5z" fill="${C}"/><path d="M18.5 15.5v4M16.5 17.5h4"/>`,
    mountain: `<path d="M2.8 19.5l6.4-11 3.6 6 2.4-3.6 6 8.6z" fill="${B}"/><path d="M7.4 11.6l1.8-3.1 1.8 3-1 .8-.8-.7z" fill="${W}"/>`,
    bowl: `<path d="M4 11.5h16a8 8 0 0 1-16 0z" fill="${A}"/><path d="M9 8.5c-.8-1 .8-1.8 0-3M12.5 8.5c-.8-1 .8-1.8 0-3M8 19.5h8"/>`,
    onsen: `<path d="M4 15.5c0 2.5 3.6 4.5 8 4.5s8-2 8-4.5c0-1.6-1.7-2.6-3-3H7c-1.3.4-3 1.4-3 3z" fill="${B}"/><path d="M8.5 10c-1-1.4 1-2.2 0-4M12 10c-1-1.4 1-2.2 0-4M15.5 10c-1-1.4 1-2.2 0-4"/>`,
    palette: `<path d="M12 3.8a8.2 8.2 0 0 0 0 16.4c1.3 0 1.8-.9 1.4-1.9-.5-1.1.2-2.3 1.5-2.3h1.8a3.5 3.5 0 0 0 3.5-3.5C20.2 7.6 16.5 3.8 12 3.8z" fill="${C}"/><circle cx="8.3" cy="11.5" r="1.2" fill="${A}"/><circle cx="11" cy="7.8" r="1.2" fill="${B}"/><circle cx="15.2" cy="8.4" r="1.2" fill="${G}"/>`,
    mail: `<rect x="3.5" y="6" width="17" height="12.5" rx="2.4" fill="${A}"/><path d="M4.2 7.2L12 13l7.8-5.8"/>`,
    box: `<path d="M4 8l8-4 8 4v8.6l-8 4-8-4z" fill="${C}"/><path d="M4 8l8 4 8-4M12 12v8.6"/>`,
    flask: `<path d="M9.5 3.5h5M10.5 3.5v5.3l-5 8.4a2 2 0 0 0 1.7 3h9.6a2 2 0 0 0 1.7-3l-5-8.4V3.5"/><path d="M7.4 14h9.2l2 3.2a2 2 0 0 1-1.7 3H7.1a2 2 0 0 1-1.7-3z" fill="${B}"/>`,
    list: `<path d="M9 7h10M9 12h10M9 17h10"/><circle cx="5.2" cy="7" r="1.2" fill="${A}"/><circle cx="5.2" cy="12" r="1.2" fill="${A}"/><circle cx="5.2" cy="17" r="1.2" fill="${A}"/>`,
    sync: `<path d="M18.5 9.5A7 7 0 0 0 6 7.6M5.5 14.5A7 7 0 0 0 18 16.4"/><path d="M6 4v3.6h3.6M18 20v-3.6h-3.6"/>`,
    offline: `<path d="M7.2 18.5a4 4 0 0 1-.4-8 5.4 5.4 0 0 1 10.4-1.2 4.6 4.6 0 0 1 .3 9.2z" fill="${W}"/><path d="M4.5 4.5l15 15"/>`,
  };
  let { name, size = 20, label = '' } = $props();
</script>

<svg class="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"
  role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>{@html P[name] || P.pin}</svg>

<style>.ic { flex: none; display: inline-block; vertical-align: -0.2em; overflow: visible; }</style>
