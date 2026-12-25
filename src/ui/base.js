export const $ = (id) => document.getElementById(id);
export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
// styles/phone.css has the same two conditions
const upright = matchMedia('(max-width: 500px), (max-width: 760px) and (min-height: 521px)'),
  flatScreen = matchMedia('(min-width: 501px) and (max-height: 520px)');
export const isPhone = () => upright.matches;
export const isSideways = () => flatScreen.matches;
export const isSmall = () => upright.matches || flatScreen.matches;
export const safeInset = (side) =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--inset-' + side)) || 0;

// Buttons must stay the same elements, or a click that lands during a refresh is lost
export function morph(to, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const sync = (current, next) => {
    const oldNodes = [...current.childNodes],
      newNodes = [...next.childNodes];
    newNodes.forEach((node, index) => {
      const old = oldNodes[index];
      if (!old) return current.append(node);
      if (old.nodeName != node.nodeName) return old.replaceWith(node);
      if (old.nodeType == 3) {
        if (old.data != node.data) old.data = node.data;
        return;
      }
      if (old.nodeType != 1) return;
      for (const { name, value } of [...node.attributes]) if (old.getAttribute(name) != value) old.setAttribute(name, value);
      for (const { name } of [...old.attributes]) if (!node.hasAttribute(name)) old.removeAttribute(name);
      sync(old, node);
      // a field changed by hand no longer follows its attribute
      if (/^(INPUT|SELECT)$/.test(old.nodeName) && old != document.activeElement && old.value != node.value)
        old.value = node.value;
    });
    for (const extra of oldNodes.slice(newNodes.length)) extra.remove();
  };
  sync(to, template.content);
}

/** Safari throws when the address changes too often */
export const replaceAddress = (address) => {
  try {
    history.replaceState(null, '', address);
  } catch {}
};

export const remember = (key, value) => {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
  return null;
};
export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
