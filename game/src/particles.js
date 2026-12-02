// Particles: skid marks that stay on the asphalt, dust kicked up off the
// racing line, sparks off the wall, boost flames and finish-line confetti.
// Skid marks live in their own capped list (they fade slowly); the rest are
// short-lived sprites updated and drawn each frame.
export function createParticles(random) {
  const marks = [];
  const puffs = [];
  const MAX_MARKS = 900;

  function addSkid(x, y, angle, strength) {
    marks.push({ x, y, angle, life: 1, strength });
    if (marks.length > MAX_MARKS) marks.splice(0, marks.length - MAX_MARKS);
  }

  function burst(x, y, count, color, speed, life, size, gravity = 0) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      puffs.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: life * (0.6 + random() * 0.7),
        maxLife: life,
        size: size * (0.7 + random() * 0.6),
        color,
        gravity,
      });
    }
  }

  return {
    marks,
    puffs,
    addSkid,
    dust(x, y) {
      burst(x, y, 2, 'rgba(214, 196, 160, 0.55)', 46, 0.7, 7, -12);
    },
    sparks(x, y, nx, ny) {
      for (let i = 0; i < 6; i += 1) {
        puffs.push({
          x, y,
          vx: nx * 120 + (random() - 0.5) * 260,
          vy: ny * 120 + (random() - 0.5) * 260,
          life: 0.4 + random() * 0.25,
          maxLife: 0.6,
          size: 2.5 + random() * 2,
          color: '#ffd75e',
          gravity: 0,
        });
      }
    },
    flame(x, y, angle) {
      const bx = x - Math.cos(angle) * 26;
      const by = y - Math.sin(angle) * 26;
      burst(bx, by, 3, '#ff9a3c', 90, 0.32, 8, 0);
      burst(bx, by, 2, '#ffe08a', 60, 0.22, 5, 0);
    },
    confetti(x, y) {
      const colors = ['#ff5a2a', '#ffd75e', '#2f7fe0', '#37b24d', '#ff7ad9'];
      for (let i = 0; i < 90; i += 1) {
        puffs.push({
          x: x + (random() - 0.5) * 320,
          y: y - random() * 120,
          vx: (random() - 0.5) * 120,
          vy: 40 + random() * 90,
          life: 1.6 + random() * 1.2,
          maxLife: 2.8,
          size: 4 + random() * 4,
          color: colors[Math.floor(random() * colors.length)],
          gravity: 60,
        });
      }
    },
    update(dt) {
      for (let i = marks.length - 1; i >= 0; i -= 1) {
        marks[i].life -= dt * 0.05;
        if (marks[i].life <= 0) marks.splice(i, 1);
      }
      for (let i = puffs.length - 1; i >= 0; i -= 1) {
        const p = puffs[i];
        p.life -= dt;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) puffs.splice(i, 1);
      }
    },
  };
}
