(async () => {
  if (document.fonts) await document.fonts.ready;
  await new Promise(r => setTimeout(r, 300));

  const lum = (rgb) => {
    const c = rgb.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const parse = (s) => {
    const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null;
    const p = m[1].split(/[,\s\/]+/).filter(Boolean).map(Number);
    return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 };
  };
  const bgOf = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const cs = getComputedStyle(n);
      const p = parse(cs.backgroundColor);
      if (p && p.a > 0.85) return p.rgb;
      n = n.parentElement;
    }
    return [255, 255, 255];
  };

  const contrastIssues = [];
  document.querySelectorAll('p, li, h1, h2, h3, a, span, b, em, i, dt, dd, th, td, code, button').forEach(el => {
    if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') return;
    const text = (el.textContent || '').trim();
    if (!text || el.children.length > 0) return;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color); if (!fg) return;
    const bg = bgOf(el);
    const f = fg.rgb.map((v, i) => Math.round(v * fg.a + bg[i] * (1 - fg.a)));
    const L1 = lum(f), L2 = lum(bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize);
    const bold = parseInt(cs.fontWeight, 10) >= 700;
    const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5;
    if (ratio < need) contrastIssues.push([cs.color, cs.fontSize, ratio.toFixed(2), need, (el.className || el.tagName).toString().slice(0, 28), text.slice(0, 44)]);
  });

  const tapIssues = [];
  document.querySelectorAll('a, button, [role=tab]').forEach(el => {
    if (!el.offsetParent) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const inline = el.tagName === 'A' && el.closest('p') && getComputedStyle(el).display === 'inline';
    if (!inline && (r.height < 44 || r.width < 24)) {
      tapIssues.push([Math.round(r.width), Math.round(r.height), (el.textContent || '').trim().slice(0, 26), (el.className || '').toString().slice(0, 24)]);
    }
  });

  const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => +h.tagName[1]);
  const headingSkips = [];
  for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i - 1] > 1) headingSkips.push(hs[i - 1] + '→' + hs[i]);

  const imgs = [...document.images];
  return JSON.stringify({
    vw: window.innerWidth,
    scrollW: document.documentElement.scrollWidth,
    docH: document.documentElement.scrollHeight,
    contrastCount: contrastIssues.length,
    contrastIssues: contrastIssues.slice(0, 14),
    tapIssues,
    h1Count: document.querySelectorAll('h1').length,
    headingSkips,
    imgsWithoutAlt: imgs.filter(i => !i.hasAttribute('alt') || !i.getAttribute('alt').trim()).length,
    imgCount: imgs.length,
    jsErrors: window.__errs || [],
  });
})()
