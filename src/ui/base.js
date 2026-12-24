/* Small helpers for the page. */
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
/* A phone held upright has the panel as a sheet at the bottom. Held sideways there is little height: the panel stands at the side, but small.
   styles/phone.css has the same two conditions */
const upright = matchMedia('(max-width: 500px), (max-width: 760px) and (min-height: 521px)'),
  low = matchMedia('(min-width: 501px) and (max-height: 520px)');
export const phone = () => upright.matches;
export const sideways = () => low.matches;
export const small = () => upright.matches || low.matches;
// what the notch and the clock of the phone take when the app runs without a browser around it: 't' at the top, 'r' at the right
export const inset = (side) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--in-' + side)) || 0;

/* Refreshes a panel in place. Buttons that stay must stay the same buttons, or a click that lands during a refresh is lost */
export function morph(to, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const sync = (a, b) => {
    const A = [...a.childNodes],
      B = [...b.childNodes];
    B.forEach((n, i) => {
      const o = A[i];
      if (!o) return a.append(n);
      if (o.nodeName != n.nodeName) return o.replaceWith(n);
      if (o.nodeType == 3) {
        if (o.data != n.data) o.data = n.data;
        return;
      }
      if (o.nodeType != 1) return;
      for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) != value) o.setAttribute(name, value);
      for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
      sync(o, n);
      // a field that was changed by hand no longer follows its attribute. The one somebody is in stays as it is
      if (/^(INPUT|SELECT)$/.test(o.nodeName) && o != document.activeElement && o.value != n.value) o.value = n.value;
    });
    for (const o of A.slice(B.length)) o.remove();
  };
  sync(to, t.content);
}

// keeps something small between visits; private windows may refuse
export const keep = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {}
  return null;
};
