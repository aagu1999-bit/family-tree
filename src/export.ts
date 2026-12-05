import { displayAge, familyOf } from './relationships';
import { term } from './igbo';
import type { Kin } from './kinship';
import type { Family, Person, Tree } from './types';

type FamilyFor = { bornFamiliesOf: (id: string) => { families: Family[]; inherited: boolean }; marriedFamiliesOf: (id: string) => Family[] };

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const slug = (s: string) => s.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/-family$/, '') || 'family';
const today = () => new Date().toISOString().slice(0, 10);

/** One row per person, opens in Excel / Google Sheets. */
export function exportSpreadsheet(tree: Tree, treeName: string, families: FamilyFor, meId: string | null, kin: (a: string, b: string) => Kin | null) {
  const byId = new Map(tree.people.map(p => [p.id, p]));
  const names = (ids: string[]) => ids.map(i => byId.get(i)?.full_name).filter(Boolean).join('; ');
  const header = ['Name', 'Not named yet', 'Age', 'Birthday', 'Passed away', 'Country', 'State / region', 'Born into family', 'Married into family',
    'Parents', 'Spouse / partner', 'Children', 'Siblings', ...(meId ? ['Relation to you'] : []), 'About'];
  const rows = [...tree.people]
    .sort((a, b) => Number(!!a.placeholder) - Number(!!b.placeholder) || a.full_name.localeCompare(b.full_name))
    .map((p: Person) => {
      const f = familyOf(p.id, tree.relationships);
      const born = families.bornFamiliesOf(p.id), married = families.marriedFamiliesOf(p.id);
      return [
        p.full_name, p.placeholder ? 'yes' : '', displayAge(p) ?? '', p.birthday ?? '', p.deceased ? 'yes' : '',
        p.country ?? '', p.region ?? '',
        born.families.map(x => x.name).join('; ') + (born.inherited ? ' (from parents)' : ''),
        married.map(x => x.name).join('; '),
        names(f.parents), names(f.spouses), names(f.children), names(f.siblings),
        ...(meId ? [p.id === meId ? 'You' : (kin(meId, p.id) ? term(kin(meId, p.id)!.label) : '')] : []),
        p.bio ?? '',
      ];
    });
  const cell = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
  // BOM so Excel reads accents (e.g. Igbo names) correctly
  download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${slug(treeName)}-family-tree-${today()}.csv`);
}

const STYLE_PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity',
  'font-size', 'font-weight', 'font-style', 'font-family', 'paint-order', 'text-anchor'];

async function toDataUrl(href: string): Promise<string | null> {
  if (href.startsWith('data:')) return href;
  try {
    const res = await fetch(href, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise(resolve => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result as string);
      fr.onerror = () => resolve(null);
      fr.readAsDataURL(blob);
    });
  } catch { return null; }
}

/**
 * A picture of the whole web (not just what's on screen), with colours baked in so it
 * looks the same anywhere: group chats, printing, etc.
 */
export async function exportPicture(
  svg: SVGSVGElement, bounds: { minX: number; minY: number; maxX: number; maxY: number },
  treeName: string, legend: { name: string; color: string }[],
) {
  const title = `${treeName} tree · ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const pad = 40, titleH = 70, legendH = legend.length ? 50 : 0;
  const w = Math.max(bounds.maxX - bounds.minX + pad * 2, 520), h = bounds.maxY - bounds.minY + pad * 2 + titleH + legendH;
  const clone = svg.cloneNode(true) as SVGSVGElement;

  // copy the resolved (computed) styles onto the clone: CSS variables don't survive outside the page
  const src = [svg, ...svg.querySelectorAll('*')] as Element[];
  const dst = [clone, ...clone.querySelectorAll('*')] as Element[];
  src.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const style = STYLE_PROPS.map(p => `${p}:${cs.getPropertyValue(p)}`).join(';');
    dst[i].setAttribute('style', style);
    dst[i].removeAttribute('class');
  });
  // drop invisible tap targets and the pan/zoom transform; frame the whole tree
  clone.querySelectorAll('[data-edge] path:nth-child(2)').forEach(n => n.remove());
  const g = clone.querySelector(':scope > g');
  g?.setAttribute('transform', `translate(${pad - bounds.minX}, ${pad + titleH - bounds.minY})`);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
  clone.removeAttribute('style');

  const bodyStyle = getComputedStyle(document.body);
  const bg = getComputedStyle(svg).backgroundColor || bodyStyle.backgroundColor || '#ffffff';
  const ink = bodyStyle.color || '#222';
  const ns = 'http://www.w3.org/2000/svg';
  const rect = document.createElementNS(ns, 'rect');
  rect.setAttribute('width', '100%'); rect.setAttribute('height', '100%'); rect.setAttribute('fill', bg);
  clone.insertBefore(rect, clone.firstChild);
  const t = document.createElementNS(ns, 'text');
  t.setAttribute('x', String(pad)); t.setAttribute('y', String(pad + 22));
  t.setAttribute('style', `font: 700 24px system-ui, -apple-system, Segoe UI, Roboto, sans-serif; fill: ${ink}`);
  t.textContent = title;
  clone.insertBefore(t, rect.nextSibling);

  // instructions meant for the screen don't belong in a picture
  clone.querySelectorAll('text').forEach(n => { if (n.textContent?.startsWith('Not connected yet')) n.textContent = 'Not connected yet'; });
  // family colour key along the bottom
  let lx = pad;
  for (const f of legend) {
    const y = h - pad / 2 - 12;
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', String(lx + 7)); dot.setAttribute('cy', String(y)); dot.setAttribute('r', '7'); dot.setAttribute('fill', f.color);
    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', String(lx + 20)); label.setAttribute('y', String(y + 5));
    label.setAttribute('style', `font: 600 15px system-ui, -apple-system, Segoe UI, Roboto, sans-serif; fill: ${ink}`);
    label.textContent = f.name;
    clone.appendChild(dot); clone.appendChild(label);
    lx += 34 + f.name.length * 8.5;
  }

  // photos must be embedded or the browser refuses to draw them into the picture
  for (const img of clone.querySelectorAll('image')) {
    const href = img.getAttribute('href') ?? '';
    const data = await toDataUrl(href);
    if (data) img.setAttribute('href', data); else img.remove();
  }

  const xml = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  const image = new Image();
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('Could not draw the picture')); image.src = url; });
  // sharp but not enormous (phones limit canvas size)
  const scale = Math.max(1, Math.min(2, 8000 / Math.max(w, h)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.drawImage(image, 0, 0, w, h);
  URL.revokeObjectURL(url);
  const blob: Blob = await new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not create the picture'))), 'image/png'));
  download(blob, `${slug(treeName)}-family-tree-${today()}.png`);
}
