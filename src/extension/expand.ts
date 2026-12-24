// page-agent'in PageController'ı sayfadaki etkileşimli öğeleri bulur ve tıklar. Hangi öğeye
// tıklanacağına model değil bu dosyadaki kural karar verir, çünkü sayfa metni güvenilir değildir.
const MAX_CLICKS = 40;

/** Yalnızca "kapalı bölüm açma" düğmeleri. Bağlantı, form ve gönderme düğmeleri asla. */
export function isSafeExpander(el: Element, root: Element): boolean {
  if (!root.contains(el) || el.closest('form, nav, footer, dialog, [role=dialog], a[href]')) return false;
  if (el.tagName === 'SUMMARY') return !(el.parentElement as HTMLDetailsElement | null)?.open;
  if (el.getAttribute('aria-expanded') !== 'false' || el.getAttribute('aria-haspopup')) return false;
  return el.tagName === 'BUTTON' || (el.getAttribute('role') === 'button' && el.tagName !== 'INPUT');
}

export async function expandCollapsed(root: Element): Promise<number> {
  if (!root.querySelector('details:not([open]), [aria-expanded="false"]')) return 0;
  const { PageController } = await import('@page-agent/page-controller');
  const controller = new PageController({ viewportExpansion: -1, enableMask: false, highlightOpacity: 0, highlightLabelOpacity: 0 });
  const [x, y] = [scrollX, scrollY];
  let opened = 0;
  try {
    await controller.updateTree();
    // Düz metin çıktısı yerine gerçek DOM başvurusu denetlenir: sayfa "[12]<button>" yazarak
    // dizin taklidi yapabilir ama öğenin kendisini taklit edemez.
    const map = (controller as unknown as { selectorMap: Map<number, { ref: Element }> }).selectorMap;
    for (const [index, { ref }] of map) {
      if (opened >= MAX_CLICKS) break;
      if (!isSafeExpander(ref, root)) continue;
      if ((await controller.clickElement(index)).success) opened++;
    }
  } finally {
    await controller.cleanUpHighlights();
    controller.dispose();
    scrollTo(x, y);
  }
  return opened;
}
