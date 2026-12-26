/** Everything around the 3D view: buttons, room list, photo strip, sharing, the showing form. */
import { roomSize } from './geometry.ts';
import { PHOTO, type Tour } from './viewer.ts';
import type { House } from './types.ts';

declare global { interface Window { umami?: { track?: (name: string, data?: Record<string, string>) => void }; tour?: Tour } }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export async function start(load: () => Promise<{ default: unknown }>) {
  const root = $('tour'), slug = root.dataset.slug!, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Counts only: which house, never who. */
  const track = (name: string) => { try { window.umami?.track?.(name, { listing: slug }); } catch { /* counting is optional */ } };
  const flat = (on: boolean) => { document.body.classList.toggle('is-flat', on); if (on) $('flat').focus(); };
  $('flat-close').onclick = () => flat(false);
  setupForm(track);

  let tour: Tour, house: House;
  try {
    const [{ Tour }, file] = await Promise.all([import('./viewer.ts'), load()]);
    house = file.default as House;
    // Let the loading picture paint before the build takes the main thread.
    await new Promise((r) => setTimeout(r, 30));
    tour = new Tour(root, house);
  } catch (e) {
    console.warn('3D view unavailable:', e);
    document.body.classList.add('no-3d'); flat(true);
    return;
  }
  if (import.meta.env.DEV) window.tour = tour;
  tour.renderer.domElement.addEventListener('webglcontextlost', () => { document.body.classList.add('no-3d'); flat(true); });

  const say = (text: string, ms = 0) => { const t = $('toast'); t.textContent = text; t.hidden = !text; clearTimeout(say.timer); if (ms) say.timer = window.setTimeout(() => (t.hidden = true), ms); };
  say.timer = 0;

  // Views.
  const views = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')];
  let walked = false, lastPhoto = 0;
  const stepIn = () => { const start = house.levels[0].rooms.find((r) => r.id === 'foyer') ?? house.levels[0].rooms[0]; tour.enter(house.levels[0].id, start.id); };
  for (const b of views) b.onclick = () => {
    const v = b.dataset.view!;
    panel(null);
    if (v === 'walk') { if (tour.view === 'photo') tour.show('walk'); else if (tour.view !== 'walk') stepIn(); }
    else if (v === 'photo') tour.photo(lastPhoto);
    else tour.show(v);
    tour.renderer.domElement.focus({ preventScroll: true });
  };

  // Switches.
  const flip = (id: string, get: () => boolean, set: (on: boolean) => void) => ($(id).onclick = () => { set(!get()); sync(); });
  flip('b-furniture', () => tour.furniture, (on) => { tour.setFurniture(on); say(on ? 'Virtual furniture on' : 'Virtual furniture off', 1800); });
  flip('b-low', () => tour.low, (on) => tour.setLow(on));
  flip('b-measure', () => tour.measuring, (on) => { if (on && tour.view === 'photo') tour.show('walk'); tour.setMeasuring(on); say(on ? 'Tap two points to measure between them' : ''); });
  tour.onmeasure = (text, points) => {
    if (!tour.measuring) return;
    if (points === 2) { say(`${text}, approximate`); track('3d-measure-used'); } else if (points === 1) say('Now tap the second point');
  };

  // Rooms and photos.
  const panels = ['rooms', 'more'];
  function panel(id: string | null) {
    for (const p of panels) { $(p).hidden = p !== id; $(`b-${p}`).setAttribute('aria-expanded', String(p === id)); }
    if (id) { say(''); $(id).querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true }); }
  }
  for (const p of panels) $(`b-${p}`).onclick = () => panel($(p).hidden ? p : null);
  document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach((b) => (b.onclick = () => { const p = b.dataset.close!; panel(null); $(`b-${p}`).focus(); }));
  document.querySelectorAll<HTMLButtonElement>('[data-room]').forEach((b) => (b.onclick = () => { const [l, r] = b.dataset.room!.split('/'); panel(null); tour.enter(l, r); tour.renderer.domElement.focus({ preventScroll: true }); }));
  $('b-flat').onclick = () => { panel(null); flat(true); };
  root.addEventListener('pointerdown', () => panel(null));
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (document.body.classList.contains('is-flat') && !document.body.classList.contains('no-3d')) flat(false);
    else if (panels.some((p) => !$(p).hidden)) { const p = panels.find((x) => !$(x).hidden)!; panel(null); $(`b-${p}`).focus(); }
    else if (tour.measuring) { tour.setMeasuring(false); say(''); sync(); }
    else if (tour.view === 'photo') tour.show('walk');
  });

  const img = $<HTMLImageElement>('photo'), fade = $<HTMLInputElement>('fade');
  const photos = JSON.parse($('photo-data').textContent!) as Record<string, { src: string; srcset: string; alt: string }>;
  const setFade = (v: number) => { fade.value = String(v); img.style.opacity = String(v / 100); };
  fade.oninput = () => { img.style.transition = 'none'; img.style.opacity = String(+fade.value / 100); };
  $('p-prev').onclick = () => tour.photo((tour.spot + house.spots.length - 1) % house.spots.length);
  $('p-next').onclick = () => tour.photo((tour.spot + 1) % house.spots.length);
  $('p-walk').onclick = () => { tour.show('walk'); tour.renderer.domElement.focus({ preventScroll: true }); };
  let shown = -1;
  const showPhoto = () => {
    const i = tour.spot, bar = $('photobar');
    if (i === shown) return;
    shown = i; bar.hidden = i < 0;
    img.style.transition = 'none'; setFade(0);
    if (i < 0) { img.hidden = true; return; }
    lastPhoto = i;
    const s = house.spots[i], p = photos[s.photo];
    $('p-title').textContent = s.title; $('p-count').textContent = `${i + 1} of ${house.spots.length}`;
    track('3d-photo-opened');
    if (!p) { img.hidden = true; return; }
    img.hidden = false; img.alt = p.alt; img.srcset = p.srcset; img.src = p.src;
    // Arrive in the model, then let the photo come up over it.
    img.decode().then(() => { if (tour.spot !== i) return; img.style.transition = calm ? 'none' : 'opacity .9s ease .35s'; void img.offsetWidth; setFade(100); }, () => { if (tour.spot === i) say('That photo didn’t load', 2500); });
  };

  const where = $('where');
  const sync = () => {
    for (const b of views) b.setAttribute('aria-pressed', String(b.dataset.view === tour.view));
    $('b-furniture').setAttribute('aria-pressed', String(tour.furniture)); $('b-low').setAttribute('aria-pressed', String(tour.low)); $('b-measure').setAttribute('aria-pressed', String(tour.measuring));
    $('b-low').hidden = !house.levels.some((l) => l.id === tour.view);
    const r = tour.room;
    where.textContent = r && !r.minor && !r.solid ? `${r.name}, ${roomSize(r)}` : '';
    showPhoto();
    if (tour.view === 'walk' && !walked) { walked = true; track('3d-walk-started'); if (!tour.measuring) say(matchMedia('(pointer: coarse)').matches ? 'Drag to look around. Tap the floor or a door to walk there.' : 'Drag to look. Click the floor or a door to walk there, or use W A S D.', 6000); }
  };
  tour.onchange = sync;

  // The address bar always holds a link to what's on screen.
  let mine = '', timer = 0;
  tour.onmove = () => { clearTimeout(timer); timer = window.setTimeout(() => { mine = `#${tour.state}`; if (mine !== location.hash) history.replaceState(null, '', mine); }, 350); };
  const follow = () => { if (location.hash.length > 1 && location.hash !== mine) tour.restore(location.hash.slice(1)); };
  addEventListener('hashchange', follow);
  $('b-share').onclick = async () => {
    const url = location.href.split('#')[0] + `#${tour.state}`; panel(null);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: document.title, url }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(url); say('Link to this view copied', 2200); } catch { say(url); }
  };
  follow(); sync();
  root.style.setProperty('--photo', String(PHOTO));
  document.body.classList.add('is-ready');
  track('3d-tour-opened');
}

/** The site's own listing form, fetched only when someone asks for a showing. */
function setupForm(track: (name: string) => void) {
  const box = document.getElementById('showing') as HTMLDialogElement | null, tpl = document.getElementById('showing-form') as HTMLTemplateElement | null;
  if (!box) return;
  const open = () => {
    if (tpl && !box.dataset.ready) {
      box.dataset.ready = '1';
      const host = document.getElementById('showing-host')!;
      // Built fresh, not moved out of the template, so the browser runs the form's scripts.
      host.append(document.importNode(tpl.content, true));
      let sent = false;
      new MutationObserver(() => {
        const pick = host.querySelector<HTMLSelectElement>('select:not([data-set])');
        if (pick) { pick.dataset.set = '1'; const o = [...pick.options].find((x) => /showing|tour|visit/i.test(x.text)); if (o) pick.value = o.value; }
        if (!sent && host.querySelector('.jwrg-success')) { sent = true; track('3d-showing-requested'); }
      }).observe(host, { childList: true, subtree: true });
    }
    box.showModal();
  };
  document.querySelectorAll<HTMLButtonElement>('[data-showing]').forEach((b) => (b.onclick = open));
  document.getElementById('showing-close')!.onclick = () => box.close();
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
}
