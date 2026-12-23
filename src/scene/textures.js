/* Every surface picture is painted here in the browser, so none of them has to be downloaded.
   S is the size of one facade picture in pixels: 512 on computers, 256 on phones. */
import * as T from 'three';

export function makeTextures(S) {
  const rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cv = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d', { willReadFrequently: true })];
  };
  const wrap = (t, mip = true) => {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = mip;
    t.colorSpace = T.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  /* four kinds of seamless noise in one small picture; replaces costly maths for every pixel */
  function noise() {
    const n = 256,
      d = new Uint8Array(n * n * 4),
      r = rnd(7),
      lat = (c) => {
        const g = Float32Array.from({ length: c * c }, r),
          k = c / n;
        return (x, y) => {
          x *= k;
          y *= k;
          const i = x | 0,
            j = y | 0;
          let u = x - i,
            v = y - j;
          u = u * u * (3 - 2 * u);
          v = v * v * (3 - 2 * v);
          const a = g[j * c + i],
            b = g[j * c + ((i + 1) % c)],
            e = g[((j + 1) % c) * c + i],
            f = g[((j + 1) % c) * c + ((i + 1) % c)];
          return (a + (b - a) * u) * (1 - v) + (e + (f - e) * u) * v;
        };
      };
    const a = lat(8),
      b = lat(16),
      c = lat(32),
      e = lat(64),
      f = lat(128);
    for (let y = 0, i = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        d[i++] = c(x, y) * 255;
        d[i++] = (a(x, y) * 0.34 + b(x, y) * 0.27 + c(x, y) * 0.18 + e(x, y) * 0.13 + f(x, y) * 0.08) * 255;
        d[i++] = e(x, y) * 255;
        d[i++] = r() * 255;
      }
    return wrap(new T.DataTexture(d, n, n, T.RGBAFormat));
  }

  /* facades: each picture is 4 bays wide and 4 floors high (12.8 m).
     The alpha channel says what a pixel is: 255 painted wall that takes the building's colour, 128 anything else, 64 lit sign, 0 glass */
  function facades() {
    const L = [],
      C = 128;
    const layer = (seed, fn) => {
      const [, g] = cv(S, S),
        [, h] = cv(S, S),
        r = rnd(seed);
      g.scale(S / 512, S / 512);
      h.scale(S / 512, S / 512);
      const box = (x, y, w, t, col, m = 255) => {
        g.fillStyle = col;
        g.fillRect(x, y, w, t);
        h.fillStyle = `rgb(${m},${m},${m})`;
        h.fillRect(x, y, w, t);
      };
      const dim = (x, y, w, t, a, b, side) => {
        const q = side ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + t);
        q.addColorStop(0, `rgba(8,8,14,${a})`);
        q.addColorStop(1, `rgba(8,8,14,${b})`);
        g.fillStyle = q;
        g.fillRect(x, y, w, t);
      };
      const grit = (n, a) => {
        for (let i = 0; i < n; i++) {
          const k = r() < 0.5 ? 0 : 255,
            w = 1 + r() * 7;
          g.fillStyle = `rgba(${k},${k},${k},${r() * a})`;
          g.fillRect(r() * 512, r() * 512, w, 1 + r() * 7);
        }
      };
      const streak = (n, a) => {
        for (let i = 0; i < n; i++) {
          const y = r() * 460,
            t = 20 + r() * 90;
          dim(r() * 512, y, 1 + r() * 5, t, a * r(), 0);
        }
      };
      const glass = (x, y, w, t, o = {}) => {
        dim(x - 4, y - 4, w + 8, t + 8, 0.35, 0.15);
        box(x, y, w, t, o.frame || '#6a5d50', 128);
        const n = o.panes || 2,
          f = o.f || 3,
          pw = (w - f) / n;
        for (let i = 0; i < n; i++) {
          const v = (34 + r() * 26) | 0;
          box(x + f + i * pw, y + f, pw - f, t - f * 2, o.col || `rgb(${v},${v + 8},${v + 12})`, 0);
          if (r() < (o.cur ?? 0.45)) {
            const q = (90 + r() * 90) | 0;
            g.fillStyle = `rgba(${q},${(q * 0.9) | 0},${(q * 0.74) | 0},.55)`;
            g.fillRect(x + f + i * pw, y + f, pw - f, (t - f * 2) * (0.35 + r() * 0.65));
          }
        }
        if (o.bars) {
          g.fillStyle = '#1d1d1f88';
          for (let q = x + 6; q < x + w - 3; q += 7) g.fillRect(q, y + 2, 1.4, t - 4);
          for (let q = y + 10; q < y + t; q += 15) g.fillRect(x, q, w, 1.4);
        }
      };
      const hood = (x, y, w) => {
        box(x - 9, y - 13, w + 18, 7, '#f3f1ea');
        dim(x - 7, y - 6, w + 14, 20, 0.5, 0);
      };
      const sill = (x, y, w) => {
        box(x - 4, y, w + 8, 4, '#dedad0');
        dim(x + r() * 6, y + 4, w * 0.8, 26, 0.16, 0);
      };
      const slab = (y, a = 0.28) => {
        box(0, y, 512, 5, '#e4e0d7');
        dim(0, y + 5, 512, 9, a, 0);
      };
      const cells = (f) => {
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) f(i * C, j * C, i, j);
      };
      const ac = (x, y) => {
        box(x, y, 24, 17, '#d5d6d3', 128);
        g.fillStyle = '#77797a';
        g.beginPath();
        g.arc(x + 9, y + 8.5, 6, 0, 7);
        g.fill();
        dim(x, y + 17, 24, 8, 0.3, 0);
      };
      const cloth = (x, y, w) => {
        for (let q = x; q < x + w - 8; q += 9 + r() * 6)
          if (r() < 0.6)
            box(
              q,
              y,
              7 + r() * 5,
              13 + r() * 14,
              ['#b8453a', '#d9b13b', '#3d6ea8', '#e8e4da', '#4d8a5a', '#8c4a83'][(r() * 6) | 0],
              128,
            );
      };
      const rail = (x, y, w, t) => {
        g.fillStyle = '#26282aaa';
        for (let q = x; q < x + w; q += 6) g.fillRect(q, y, 1.6, t);
        g.fillRect(x, y, w, 3);
        g.fillRect(x, y + t - 3, w, 3);
      };
      fn({ g, h, r, box, dim, grit, streak, glass, hood, sill, slab, cells, ac, cloth, rail });
      const a = g.getImageData(0, 0, S, S).data,
        b = h.getImageData(0, 0, S, S).data,
        o = new Uint8Array(S * S * 4);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const p = (y * S + x) * 4,
            q = ((S - 1 - y) * S + x) * 4;
          o[q] = a[p];
          o[q + 1] = a[p + 1];
          o[q + 2] = a[p + 2];
          o[q + 3] = b[p];
        }
      L.push(o);
    };
    const W = '#dcd8cf';
    // 0 plain house: hooded windows, a bathroom vent, pipes
    layer(3, (p) => {
      p.box(0, 0, 512, 512, W);
      p.grit(900, 0.05);
      p.streak(46, 0.22);
      p.cells((x, y, i, j) => {
        if ((i + j * 3) % 5 == 3) {
          p.glass(x + 48, y + 40, 26, 24, { panes: 1, frame: '#b9b4aa' });
          p.sill(x + 48, y + 64, 26);
        } else {
          p.glass(x + 34, y + 38, 60, 56, { bars: 1, frame: i % 2 ? '#6b4a34' : '#e6e2d8' });
          p.hood(x + 34, y + 38, 60);
          p.sill(x + 34, y + 94, 60);
          if (p.r() < 0.3) p.ac(x + 98, y + 66);
        }
      });
      for (const x of [130, 387]) {
        p.box(x, 0, 5, 512, '#c9c5bc', 128);
        p.dim(x + 5, 0, 5, 512, 0.25, 0, 1);
      }
      for (let j = 0; j < 4; j++) p.slab(j * C);
    });
    // 1 house with balconies
    layer(5, (p) => {
      p.box(0, 0, 512, 512, W);
      p.grit(900, 0.05);
      p.streak(30, 0.2);
      p.cells((x, y, i) => {
        if (i == 1 || i == 2) {
          p.box(x + (i == 1 ? 8 : 0), y + 8, 120, 116, '#8f8a82');
          p.dim(x, y + 8, 128, 116, 0.62, 0.35);
          p.glass(x + (i == 1 ? 26 : 30), y + 32, 44, 84, { panes: 2, frame: '#5a3f2e' });
          if (p.r() < 0.55) p.cloth(x + 12, y + 44, 100);
          p.box(x + (i == 1 ? 6 : 0), y + 84, 122, 7, '#eeeae2');
          p.rail(x + (i == 1 ? 6 : 0), y + 88, 122, 36);
        } else {
          p.glass(x + 32, y + 36, 64, 56, { panes: 3, bars: p.r() < 0.5, frame: '#e9e6de' });
          p.hood(x + 32, y + 36, 64);
          p.sill(x + 32, y + 92, 64);
        }
      });
      for (let j = 0; j < 4; j++) p.slab(j * C, 0.34);
    });
    // 2 older, stained plaster with small shuttered windows
    layer(9, (p) => {
      p.box(0, 0, 512, 512, '#d3cbbb');
      p.grit(1700, 0.09);
      p.streak(120, 0.34);
      for (let i = 0; i < 9; i++) {
        p.g.fillStyle = `rgba(120,112,98,${0.1 + p.r() * 0.14})`;
        p.g.beginPath();
        p.g.ellipse(p.r() * 512, p.r() * 512, 20 + p.r() * 46, 12 + p.r() * 30, p.r() * 3, 0, 7);
        p.g.fill();
      }
      p.cells((x, y) => {
        const w = 40 + p.r() * 18;
        p.glass(x + 64 - w / 2, y + 42, w, 54, { bars: 1, frame: p.r() < 0.5 ? '#4c6a52' : '#5b3b2a', cur: 0.2 });
        if (p.r() < 0.7) p.hood(x + 64 - w / 2, y + 42, w);
        p.sill(x + 64 - w / 2, y + 96, w);
      });
      for (let j = 0; j < 4; j++) p.slab(j * C, 0.22);
    });
    // 3 newer house: stone strip and wide windows
    layer(13, (p) => {
      p.box(0, 0, 512, 512, '#e6e4de');
      p.grit(500, 0.035);
      p.box(0, 0, 118, 512, '#7d6350', 128);
      for (let y = 0; y < 512; y += 11)
        for (let x = 0; x < 118; x += 22) {
          const v = (92 + p.r() * 44) | 0;
          p.box(x + (y % 22 ? 0 : -9), y, 21, 10, `rgb(${v + 18},${v - 6},${v - 28})`, 128);
        }
      p.cells((x, y, i) => {
        if (!i) p.glass(x + 38, y + 34, 44, 66, { panes: 1, frame: '#2d2f31' });
        else if (i < 3) {
          p.glass(x + (i == 1 ? 24 : 0), y + 30, 104, 78, { panes: 3, frame: '#2d2f31', col: '#39464d' });
        } else {
          p.dim(x + 6, y + 8, 116, 114, 0.55, 0.4);
          p.glass(x + 22, y + 30, 80, 88, { panes: 2, frame: '#2d2f31' });
          p.box(x + 4, y + 84, 120, 40, '#8fa6ab', 60);
        }
      });
      for (let j = 0; j < 4; j++) {
        p.box(0, j * C, 512, 9, '#f4f3ef');
        p.dim(118, j * C + 9, 394, 12, 0.3, 0);
      }
    });
    // 4 apartment block: window, balcony, window, balcony, in beige and brown
    layer(17, (p) => {
      p.box(0, 0, 512, 512, '#dad3c4');
      p.grit(500, 0.04);
      p.streak(40, 0.16);
      p.box(128, 0, 14, 512, '#96755a', 128);
      p.box(384, 0, 14, 512, '#96755a', 128);
      p.cells((x, y, i) => {
        if (i % 2) {
          p.box(x + 14, y + 6, 112, 120, '#7d776d');
          p.dim(x + 14, y + 6, 112, 120, 0.7, 0.4);
          p.glass(x + 32, y + 36, 62, 86, { panes: 2, frame: '#cfcac0' });
          if (p.r() < 0.5) p.cloth(x + 24, y + 48, 90);
          p.box(x + 12, y + 92, 116, 32, '#cfc6b4');
          p.dim(x + 12, y + 92, 116, 5, 0.3, 0);
        } else {
          p.glass(x + 30, y + 38, 66, 52, { panes: 3, frame: '#dcd8ce' });
          p.hood(x + 30, y + 38, 66);
          if (p.r() < 0.55) p.ac(x + 48, y + 98);
        }
      });
      for (let j = 0; j < 4; j++) p.slab(j * C, 0.3);
    });
    // 5 apartment tower: deep balconies between white frames
    layer(21, (p) => {
      p.box(0, 0, 512, 512, '#e9e7e1');
      p.grit(300, 0.03);
      p.cells((x, y, i) => {
        if (i == 0 || i == 3) {
          p.glass(x + 26, y + 30, 76, 66, { panes: 2, frame: '#f1efe9' });
          if (p.r() < 0.3) p.ac(x + 52, y + 102);
        } else {
          p.dim(x, y + 10, 128, 114, 0.74, 0.5);
          p.glass(x + 12, y + 28, 100, 94, { panes: 3, frame: '#d9d6cf' });
          p.box(x, y + 88, 128, 36, '#a7b7ba', 70);
          p.rail(x, y + 86, 128, 38);
        }
      });
      p.box(118, 0, 12, 512, '#f6f5f1');
      p.box(382, 0, 12, 512, '#f6f5f1');
      p.box(250, 0, 10, 512, '#f6f5f1');
      for (let j = 0; j < 4; j++) {
        p.box(0, j * C, 512, 9, '#f6f5f1');
        p.dim(0, j * C + 9, 512, 12, 0.34, 0);
      }
    });
    // 6 office with long strips of window
    layer(25, (p) => {
      p.box(0, 0, 512, 512, '#dfe0de');
      p.grit(260, 0.03);
      for (let j = 0; j < 4; j++) {
        p.dim(0, j * C + 30, 512, 8, 0.5, 0.2);
        for (let x = 0; x < 512; x += 43) {
          const v = (38 + p.r() * 34) | 0;
          p.box(x, j * C + 36, 41, 72, `rgb(${v},${v + 15},${v + 22})`, 0);
          if (p.r() < 0.3) {
            p.g.fillStyle = '#c9c6bb66';
            p.g.fillRect(x, j * C + 36, 41, 20 + p.r() * 40);
          }
        }
        p.box(0, j * C + 104, 512, 4, '#a9acab', 128);
        p.box(0, j * C, 512, 2, '#b3b5b3');
        p.dim(0, j * C + 108, 512, 20, 0.14, 0);
      }
    });
    // 7 and 8 glass towers
    const curtain = (seed, base, fin) =>
      layer(seed, (p) => {
        p.box(0, 0, 512, 512, '#8d9698', 128);
        for (let j = 0; j < 4; j++)
          for (let x = 0; x < 512; x += 64) {
            const v = (p.r() * 22) | 0,
              q = base.map((c) => c + v);
            p.box(x + 2, j * C + 2, 60, 92, `rgb(${q})`, 0);
            p.box(x + 2, j * C + 96, 60, 30, `rgb(${q.map((c) => (c * 0.72) | 0)})`, 34);
          }
        if (fin)
          for (let x = 0; x < 512; x += 32) {
            p.box(x, 0, 6, 512, '#c4c2bb', 128);
            p.dim(x + 6, 0, 8, 512, 0.4, 0, 1);
          }
      });
    curtain(29, [58, 84, 100], 0);
    curtain(31, [56, 66, 66], 1);
    // 9 shops at street level: 4 rows of 4
    layer(37, (p) => {
      const Wd = [
          ['ಬೇಕರಿ', 'BAKERY'],
          ['ಮೆಡಿಕಲ್ಸ್', 'MEDICALS'],
          ['ಹೋಟೆಲ್', 'HOTEL'],
          ['ಸಿಲ್ಕ್ಸ್', 'SILKS'],
          ['ಮೊಬೈಲ್', 'MOBILES'],
          ['ಚಾಟ್ಸ್', 'CHATS'],
          ['ಸ್ಟೋರ್ಸ್', 'STORES'],
          ['ಕಾಫಿ', 'COFFEE'],
        ],
        Cl = ['#b3221f', '#14508f', '#e6b616', '#14713f', '#c8551b', '#f0ede6', '#741d56', '#0d6e78'];
      p.box(0, 0, 512, 512, '#b9b4aa');
      p.cells((x, y, i, j) => {
        const k = i + j * 4,
          c = Cl[(k * 5 + j) % 8],
          t = Wd[(k * 3 + j) % 8],
          dark = c == '#e6b616' || c == '#f0ede6';
        p.dim(x, y + 40, 128, 88, 0.5, 0.2);
        if (k % 5 == 2) {
          p.box(x + 5, y + 40, 118, 86, '#8d9296', 128);
          for (let q = y + 42; q < y + 124; q += 5) p.dim(x + 5, q, 118, 3, 0.3, 0);
        } else {
          p.box(x + 5, y + 40, 118, 86, '#3a2f26', 40);
          for (let q = 0; q < 3; q++)
            for (let z = x + 9; z < x + 116; z += 7 + p.r() * 6)
              p.box(
                z,
                y + 52 + q * 22,
                5 + p.r() * 5,
                14,
                `hsl(${p.r() * 70 + (p.r() < 0.3 ? 180 : 0)},${14 + p.r() * 30}%,${30 + p.r() * 34}%)`,
                40,
              );
          p.dim(x + 5, y + 40, 118, 30, 0.5, 0);
        }
        p.box(x + 2, y + 5, 124, 35, c, 64);
        p.g.fillStyle = dark ? '#3a1512' : '#fff';
        p.g.textAlign = 'center';
        p.g.font = '600 19px "Anek Kannada Variable","Noto Sans Kannada",sans-serif';
        p.g.fillText(t[0], x + 64, y + 21);
        p.g.font = '700 13px "Anek Latin Variable",sans-serif';
        p.g.fillText(t[1], x + 64, y + 35);
        p.dim(x + 2, y + 40, 124, 10, 0.6, 0);
      });
    });
    // 10 workshop walls of ribbed sheet
    layer(41, (p) => {
      p.box(0, 0, 512, 512, '#c3c9cb');
      for (let x = 0; x < 512; x += 12) {
        p.dim(x, 0, 6, 512, 0.2, 0, 1);
      }
      p.streak(70, 0.3);
      for (let j = 0; j < 4; j += 2)
        for (let x = 20; x < 512; x += 128) p.glass(x, j * C + 24, 88, 34, { panes: 4, frame: '#8a8f90', cur: 0 });
    });
    // 11 flat concrete roof, 12 metal sheet or tile
    layer(43, (p) => {
      p.box(0, 0, 512, 512, '#bfb9ad');
      p.grit(2600, 0.1);
      for (let i = 0; i < 420; i++) {
        const k = p.r() < 0.55 ? 40 : 240;
        p.g.fillStyle = `rgba(${k},${k},${(k * 0.95) | 0},${0.015 + p.r() * 0.04})`;
        p.g.beginPath();
        p.g.ellipse(p.r() * 512, p.r() * 512, 5 + p.r() * 34, 4 + p.r() * 22, p.r() * 3, 0, 7);
        p.g.fill();
      }
      p.g.strokeStyle = '#6d675d55';
      p.g.lineWidth = 2;
      for (let q = 0; q < 512; q += 128) {
        p.g.strokeRect(q, -4, 0.1, 520);
        p.g.strokeRect(-4, q, 520, 0.1);
      }
    });
    layer(47, (p) => {
      p.box(0, 0, 512, 512, '#cfcfcb');
      for (let x = 0; x < 512; x += 16) {
        p.dim(x, 0, 9, 512, 0.3, 0.02, 1);
      }
      p.streak(90, 0.26);
      for (let y = 0; y < 512; y += 171) p.dim(0, y, 512, 8, 0.28, 0);
    });
    const n = S * S * 4,
      d = new Uint8Array(n * L.length);
    L.forEach((o, i) => d.set(o, i * n));
    const t = wrap(new T.DataArrayTexture(d, S, S, L.length));
    t.anisotropy = S > 256 ? 4 : 2;
    return t;
  }

  /* seven kinds of tree. Red holds leaf detail, green tells leaves from trunk */
  function trees() {
    const s = S > 256 ? 512 : 128,
      [c, g] = cv(s * 4, s * 2);
    g.scale(s / 256, s / 256);
    const crown = (ox, oy, seed, cx, cy, rx, ry, n, cr, trunk) => {
      const r = rnd(seed),
        at = [];
      if (trunk) {
        g.strokeStyle = 'rgb(120,0,0)';
        g.lineCap = 'round';
        const [w, br] = trunk;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(ox + 128, oy + 256);
        g.lineTo(ox + 128, oy + cy + ry * 0.3);
        g.stroke();
        g.lineWidth = w * 0.55;
        for (let i = 0; i < br; i++) {
          const a = -2.6 + (2.1 * i) / Math.max(1, br - 1);
          g.beginPath();
          g.moveTo(ox + 128, oy + cy + ry * 0.75);
          g.lineTo(ox + cx + Math.cos(a) * rx * 0.7, oy + cy + Math.sin(a) * ry * 0.3);
          g.stroke();
        }
      }
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283,
          q = Math.sqrt(r()) * 0.86;
        at.push([cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q, cr * (0.75 + r() * 0.6)]);
      }
      at.sort((a, b) => a[1] - b[1] + (r() - 0.5) * 30);
      for (const [x, y, q] of at) {
        g.fillStyle = 'rgb(48,255,0)';
        g.beginPath();
        g.ellipse(ox + x, oy + y + q * 0.08, q * 0.8, q * 0.64, 0, 0, 7);
        g.fill();
        for (let k = 0, m = S > 256 ? 230 : 84, z = S > 256 ? 0.52 : 1; k < m; k++) {
          const a = r() * 6.283,
            d = Math.sqrt(r()) * q,
            dx = Math.cos(a) * d,
            dy = Math.sin(a) * d * 0.82,
            up = 0.5 - (dy / q) * 0.5,
            l = Math.max(18, Math.min(255, 46 + up * 138 + (r() - 0.5) * 74 - (d < q * 0.3 ? 10 : 0))) | 0;
          g.fillStyle = `rgb(${l},255,0)`;
          g.beginPath();
          g.ellipse(ox + x + dx, oy + y + dy, (2.2 + r() * 3.6) * z, (1.5 + r() * 2.2) * z, r() * 3, 0, 7);
          g.fill();
        }
      }
    };
    crown(0, 0, 11, 128, 118, 108, 100, 34, 36, [13, 3]);
    crown(256, 0, 23, 128, 108, 118, 76, 34, 33, [13, 5]);
    crown(512, 0, 31, 128, 126, 70, 116, 30, 30, [10, 0]);
    // the coconut palm: a thin bent trunk, and long leaves that rise and then hang, each with a rib and two rows of narrow blades
    {
      const r = rnd(5),
        X = 768 + 128,
        Y = 90;
      for (let y = 256; y > Y; y -= 0.5) {
        const t = (256 - y) / (256 - Y),
          v = (((y / 5) % 1 < 0.3 ? 92 : 132) + r() * 18) | 0,
          w = 8.5 - 3.6 * t;
        g.fillStyle = `rgb(${v},0,0)`;
        g.fillRect(X - 7 * (1 - t) * (1 - t) - w / 2 + 2 * Math.sin(t * 3), y, w, 0.8);
      }
      const L = Array.from({ length: 24 }, (_, i) => {
        const a = -Math.PI * (1.17 - (1.34 * (((i * 7) % 24) + r() * 0.8)) / 24),
          side = Math.abs(Math.cos(a)),
          l = (62 + 40 * side) * (0.86 + r() * 0.28);
        return { a, side, l, up: -Math.sin(a) };
      }).sort((p, q) => q.up - p.up);
      for (const { a, side, l, up } of L) {
        const dx = Math.cos(a),
          dy = Math.sin(a),
          cx = X + dx * l * 0.56,
          cy = Y + dy * l * 0.72 - 7 * side,
          ex = X + dx * l,
          ey = Y + dy * l * 0.62 + l * (0.2 + 0.34 * side),
          at = (t) => [
            (1 - t) * (1 - t) * X + 2 * t * (1 - t) * cx + t * t * ex,
            (1 - t) * (1 - t) * Y + 2 * t * (1 - t) * cy + t * t * ey,
          ],
          base = 62 + 66 * Math.max(0, up) + r() * 22;
        g.lineCap = 'butt';
        g.strokeStyle = `rgb(${(base * 0.62) | 0},255,0)`;
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(X, Y);
        g.quadraticCurveTo(cx, cy, ex, ey);
        g.stroke();
        for (let k = 0; k < 40; k++) {
          const t = 0.07 + (0.93 * k) / 40,
            [x, y] = at(t),
            [x2, y2] = at(Math.min(1, t + 0.02)),
            [x0, y0] = at(t - 0.02),
            m = Math.hypot(x2 - x0, y2 - y0) || 1,
            tx = (x2 - x0) / m,
            ty = (y2 - y0) / m,
            w = 25 * Math.sin(Math.PI * (0.16 + 0.78 * t)) * (0.8 + r() * 0.35);
          for (const s of [-1, 1]) {
            let vx = tx * 0.62 - ty * s * 0.8,
              vy = ty * 0.62 + tx * s * 0.8 + 0.5;
            const n = Math.hypot(vx, vy);
            vx /= n;
            vy /= n;
            const v = Math.max(26, Math.min(236, base + (vy < 0.3 ? 46 : -8) + r() * 34)) | 0;
            g.strokeStyle = `rgb(${v},255,0)`;
            g.lineWidth = 1.7;
            g.beginPath();
            g.moveTo(x, y);
            g.quadraticCurveTo(x + vx * w * 0.55, y + vy * w * 0.5, x + vx * w * 0.86, y + vy * w + 2.5);
            g.stroke();
          }
        }
        g.strokeStyle = `rgb(${Math.min(235, base + 60) | 0},255,0)`;
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(X, Y);
        g.quadraticCurveTo(cx, cy, ex, ey);
        g.stroke();
      }
      g.fillStyle = 'rgb(96,0,0)';
      for (const [x, y] of [
        [-6, 6],
        [0, 9],
        [6, 6],
        [-2, 3],
        [4, 2],
      ]) {
        g.beginPath();
        g.ellipse(X + x, Y + y, 3.6, 4.4, 0, 0, 7);
        g.fill();
      }
    }
    crown(0, 256, 41, 128, 106, 114, 76, 32, 33, [12, 5]);
    crown(256, 256, 53, 128, 112, 100, 88, 30, 33, [10, 4]);
    crown(512, 256, 61, 128, 188, 112, 62, 20, 32, 0);
    crown(768, 256, 71, 128, 118, 102, 104, 34, 34, [13, 3]);
    const t = wrap(new T.CanvasTexture(c));
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    t.anisotropy = 2;
    t.premultiplyAlpha = true;
    /* so the edges of leaves do not turn bright */ return t;
  }

  /* train panels: red is the base grey, green the share of line colour, blue is glass.
     Top half is the side of a coach; bottom left the nose; bottom right the roof */
  function train() {
    const [c, g] = cv(1024, 512),
      f = (x, y, w, h, r, l = 0, b = 0) => {
        g.fillStyle = `rgb(${r},${l},${b})`;
        g.fillRect(x, y, w, h);
      };
    f(0, 0, 1024, 256, 205);
    for (let y = 196; y < 238; y += 6) f(0, y, 1024, 2, 172);
    f(0, 0, 1024, 14, 150);
    f(0, 14, 1024, 5, 210, 200);
    f(0, 38, 1024, 122, 34, 0, 30);
    f(0, 170, 1024, 17, 120, 255);
    f(0, 238, 1024, 18, 46);
    for (let i = 0; i < 4; i++) {
      const x = 92 + i * 240;
      f(x - 4, 24, 128, 214, 74);
      for (const q of [x, x + 61]) {
        f(q, 28, 59, 206, 192);
        f(q, 38, 59, 122, 34, 0, 30);
        f(q, 170, 59, 17, 120, 255);
        f(q + 12, 46, 35, 102, 26, 0, 255);
      }
      f(x + 58, 28, 4, 206, 70);
      if (i < 3) {
        f(x + 136, 50, 94, 86, 22, 0, 255);
        f(x + 181, 50, 3, 86, 60);
      }
    }
    f(14, 50, 64, 86, 22, 0, 255);
    f(948, 50, 62, 86, 22, 0, 255);
    // nose
    g.save();
    g.translate(0, 256);
    f(0, 0, 256, 256, 205);
    const mask = (i, col) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(26 + i, 22 + i);
      g.lineTo(230 - i, 22 + i);
      g.quadraticCurveTo(238 - i, 130, 206 - i, 208 - i);
      g.lineTo(50 + i, 208 - i);
      g.quadraticCurveTo(18 + i, 130, 26 + i, 22 + i);
      g.fill();
    };
    mask(0, 'rgb(130,255,0)');
    mask(12, 'rgb(20,0,60)');
    g.fillStyle = 'rgb(16,0,150)';
    g.fillRect(48, 62, 160, 92);
    f(76, 40, 104, 18, 255, 0, 255);
    for (const x of [34, 190]) {
      f(x, 176, 32, 16, 255, 0, 255);
    }
    f(98, 214, 60, 24, 60);
    g.restore();
    // roof
    g.save();
    g.translate(256, 256);
    f(0, 0, 768, 256, 150);
    for (let x = 0; x < 768; x += 32) f(x, 0, 2, 256, 132);
    for (const x of [120, 470]) {
      f(x, 62, 180, 132, 176);
      f(x + 8, 70, 164, 116, 118);
      for (const q of [x + 46, x + 132]) {
        g.fillStyle = 'rgb(54,0,0)';
        g.beginPath();
        g.arc(q, 128, 32, 0, 7);
        g.fill();
      }
    }
    g.restore();
    const t = wrap(new T.CanvasTexture(c));
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    t.anisotropy = 4;
    return t;
  }

  /* name board of a station, Kannada first as on the real ones */
  function sign(name, kn, col) {
    const [c, g] = cv(1024, 128);
    g.fillStyle = '#14316b';
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = col;
    g.fillRect(0, 112, 1024, 16);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = '600 58px "Anek Kannada Variable","Noto Sans Kannada",sans-serif';
    g.fillText(kn, 268, 76, 480);
    g.font = '600 54px "Anek Latin Variable",Arial,sans-serif';
    g.fillText(name, 760, 76, 480);
    const t = wrap(new T.CanvasTexture(c));
    t.anisotropy = 4;
    return t;
  }
  return { noise, facades, trees, train, sign, rnd };
}
