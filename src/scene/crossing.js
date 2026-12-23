/* The way from one platform to the other at a station, and a view that shows both. Which side a platform is on follows from the trains, which keep to the left. */
export function makeCrossing(K) {
  const { N, plan, LN, spotOf } = K;
  // a, b: [line, direction, platform number]; c: how you change (see planner.js)
  const crossing = (i, a, b, c) => {
    const side = ([k, dr]) => {
        const q = spotOf(i, k),
          t = [q[3], q[4]],
          isle = LN[k].isles.includes(LN[k].st[i]),
          o = (isle ? 2.7 : q[1] < 0 ? 5.3 : 5.85) * dr;
        return { x: q[0] + t[1] * o, z: q[2] - t[0] * o, y: q[1] + 1.4, t, c: q };
      },
      A = side(a),
      Z = side(b),
      put = (q, d, up = 0) => [q.x + q.t[0] * d, q.z + q.t[1] * d, q.y + up],
      dot = A.t[0] * Z.t[0] + A.t[1] * Z.t[1],
      under = Math.max(A.y, Z.y) < 0;
    let path;
    if (c.same) path = [put(A, 0), put(Z, (A.x - Z.x) * Z.t[0] + (A.z - Z.z) * Z.t[1])];
    else if (Math.abs(A.y - Z.y) < 3) {
      const f = Math.sign(dot) || 1;
      path = [put(A, 30), put(A, 17), put(A, 6, -5), put(Z, 6 * f, -5), put(Z, 17 * f), put(Z, 30 * f)];
    } // along under the tracks
    else {
      const u = (A.x - Z.x) * Z.t[0] + (A.z - Z.z) * Z.t[1],
        f = Math.sign(u) || 1;
      path = [put(A, 34), put(A, 13), put(Z, u + f * 7), put(Z, u + f * 28)];
    } // stairs from floor to floor
    const p0 = path[0],
      p1 = path.at(-1),
      m = [0, 1, 2].map((n) => (Math.min(...path.map((p) => p[n])) + Math.max(...path.map((p) => p[n]))) / 2),
      row = N.change?.[plan.S[i].id]?.side.find((r) => r.some((t) => t.split('|').includes(a[2]))) || [],
      of = (pf) => {
        for (const p of N.pat) {
          const n = p.s.indexOf(i);
          if (n >= 0 && p.pf[n] == pf) return side([p.l, p.dr]);
        }
      },
      num = row.filter((t) => /^\d/.test(t)),
      l = num.length && of(num[0].split('|')[0]),
      r = num.length && of(num.at(-1).split('|').at(-1));
    const right = l && r && l !== r ? [r.x - l.x, r.z - l.z] : [p1[0] - p0[0], p1[1] - p0[1]],
      turn = Math.abs(dot) > 0.7 ? 0.42 : 0.72,
      face = Math.atan2(-right[1], right[0]); // as in the picture: first platform on the left
    return {
      path,
      under,
      a: { x: p0[0], y: p0[2] + 1.5, z: p0[1] },
      b: { x: p1[0], y: p1[2] + 1.5, z: p1[1] },
      view: { x: m[0], z: m[1], y: m[2], d: c.same ? 92 : under ? 118 : 122, p: under ? 0.6 : 0.56, a: face + turn },
      open: under ? null : [m[0], m[1], 110],
    };
  };
  return crossing;
}
