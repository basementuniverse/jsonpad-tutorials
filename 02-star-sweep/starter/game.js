// Star Sweep: the game.
//
// Steer your ship along the bottom of the screen and catch the falling stars.
// Each star you catch in a row is worth more (10, 20, 30, 40, then 50 points),
// until you miss one or hit a rock. A round lasts exactly 60 seconds.
//
// Everything that falls is decided by the round's seed before it starts, so two
// players with the same seed play exactly the same level. That's what makes
// race mode fair, and it's the only thing the game needs from outside: this
// file knows nothing about JSONPad.
//
//   const game = StarSweep.create(canvas);
//   const score = await game.play(seed);

const StarSweep = (() => {
  const WIDTH = 480;
  const HEIGHT = 640;
  const ROUND_SECONDS = 60;
  const STAR_COUNT = 120;
  const MAX_COMBO = 5;
  const SHIP = { y: HEIGHT - 50, width: 44, height: 18, speed: 380 };
  const STUN_SECONDS = 0.75;

  // A small, fast random number generator that always gives the same numbers
  // for the same seed (Math.random() can't be seeded)
  function mulberry32(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The whole level: when and where each star and rock appears, and how fast
  // it falls. Every star can be caught before the round ends
  function makeLevel(seed) {
    const random = mulberry32(seed);
    const between = (min, max) => min + random() * (max - min);
    const things = [];

    for (let i = 0; i < STAR_COUNT; i++) {
      things.push({
        kind: 'star',
        at: 0.5 + i * 0.46 + between(-0.12, 0.12),
        x: between(20, WIDTH - 20),
        speed: between(210, 300),
        radius: 10,
      });
    }

    for (let at = 1.2; at < ROUND_SECONDS - 1; at += between(0.55, 1.1)) {
      things.push({
        kind: 'rock',
        at,
        x: between(24, WIDTH - 24),
        speed: between(240, 360),
        radius: between(12, 20),
      });
    }

    return things.sort((a, b) => a.at - b.at);
  }

  function create(canvas) {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d');
    const keys = new Set();
    let pointerX = null;
    let stopped = false;

    addEventListener('keydown', e => keys.add(e.key));
    addEventListener('keyup', e => keys.delete(e.key));
    canvas.addEventListener('pointermove', e => {
      const rect = canvas.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width) * WIDTH;
    });
    canvas.addEventListener('pointerleave', () => (pointerX = null));

    // Play one round, and resolve with the score when it ends
    function play(seed) {
      stopped = false;
      const pending = makeLevel(seed);
      const falling = [];
      const ship = { x: WIDTH / 2, stunned: 0 };
      const startedAt = performance.now();
      let score = 0;
      let combo = 1;
      let last = null;

      return new Promise(resolve => {
        let finished = false;
        const finish = value => {
          if (!finished) {
            finished = true;
            clearTimeout(timer);
            resolve(value);
          }
        };

        // A round is 60 seconds of real time, not 60 seconds of frames: the
        // browser stops drawing frames in a background tab, and the server
        // only accepts a score sent when the round's minute is up
        const timer = setTimeout(() => finish(stopped ? null : score), ROUND_SECONDS * 1000);

        function frame(time) {
          if (finished) {
            return;
          }
          if (stopped) {
            return finish(null);
          }
          // Movement uses the time since the last frame (capped, so a long
          // pause doesn't teleport anything); the round's clock is real time
          const dt = last === null ? 0 : Math.min((time - last) / 1000, 0.05);
          last = time;
          const elapsed = Math.min(ROUND_SECONDS, (time - startedAt) / 1000);

          // Release whatever is due
          while (pending.length && pending[0].at <= elapsed) {
            falling.push({ ...pending.shift(), y: -20 });
          }

          // Move the ship, unless it's still spinning from a rock
          ship.stunned = Math.max(0, ship.stunned - dt);
          if (!ship.stunned) {
            let direction = 0;
            if (keys.has('ArrowLeft') || keys.has('a')) direction -= 1;
            if (keys.has('ArrowRight') || keys.has('d')) direction += 1;
            if (direction) {
              ship.x += direction * SHIP.speed * dt;
            } else if (pointerX !== null) {
              const step = Math.sign(pointerX - ship.x) * SHIP.speed * dt;
              ship.x = Math.abs(pointerX - ship.x) < Math.abs(step) ? pointerX : ship.x + step;
            }
          }
          ship.x = Math.max(SHIP.width / 2, Math.min(WIDTH - SHIP.width / 2, ship.x));

          // Move everything that's falling, and see what the ship caught
          for (let i = falling.length - 1; i >= 0; i--) {
            const thing = falling[i];
            thing.y += thing.speed * dt;
            const caught =
              Math.abs(thing.x - ship.x) < SHIP.width / 2 + thing.radius &&
              Math.abs(thing.y - SHIP.y) < SHIP.height / 2 + thing.radius;

            if (caught && thing.kind === 'star') {
              score += 10 * combo;
              combo = Math.min(MAX_COMBO, combo + 1);
              falling.splice(i, 1);
            } else if (caught && thing.kind === 'rock' && !ship.stunned) {
              combo = 1;
              ship.stunned = STUN_SECONDS;
              falling.splice(i, 1);
            } else if (thing.y > HEIGHT + 30) {
              if (thing.kind === 'star') combo = 1;
              falling.splice(i, 1);
            }
          }

          draw(falling, ship, score, combo, Math.max(0, ROUND_SECONDS - elapsed));

          if (elapsed >= ROUND_SECONDS) {
            return finish(score);
          }
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    }

    function draw(falling, ship, score, combo, remaining) {
      context.fillStyle = '#0b1026';
      context.fillRect(0, 0, WIDTH, HEIGHT);

      for (const thing of falling) {
        context.beginPath();
        if (thing.kind === 'star') {
          context.fillStyle = '#ffd84a';
          for (let p = 0; p < 10; p++) {
            const r = p % 2 ? thing.radius * 0.45 : thing.radius;
            const a = (p / 10) * Math.PI * 2 - Math.PI / 2;
            context.lineTo(thing.x + Math.cos(a) * r, thing.y + Math.sin(a) * r);
          }
        } else {
          context.fillStyle = '#7d6b5d';
          context.arc(thing.x, thing.y, thing.radius, 0, Math.PI * 2);
        }
        context.fill();
      }

      // The ship flashes while it's stunned
      if (!ship.stunned || Math.floor(ship.stunned * 12) % 2) {
        context.fillStyle = '#5ee7ff';
        context.beginPath();
        context.moveTo(ship.x, SHIP.y - SHIP.height);
        context.lineTo(ship.x + SHIP.width / 2, SHIP.y + SHIP.height / 2);
        context.lineTo(ship.x - SHIP.width / 2, SHIP.y + SHIP.height / 2);
        context.fill();
      }

      context.fillStyle = '#fff';
      context.font = 'bold 20px system-ui, sans-serif';
      context.textAlign = 'left';
      context.fillText(`${score}`, 16, 32);
      context.textAlign = 'center';
      context.fillText(combo > 1 ? `×${combo}` : '', WIDTH / 2, 32);
      context.textAlign = 'right';
      context.fillText(`${Math.ceil(remaining)}s`, WIDTH - 16, 32);
    }

    // A title screen, or a message between rounds
    function message(lines) {
      context.fillStyle = '#0b1026';
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.fillStyle = '#fff';
      context.textAlign = 'center';
      lines.forEach((line, i) => {
        context.font = i === 0 ? 'bold 36px system-ui, sans-serif' : '18px system-ui, sans-serif';
        context.fillText(line, WIDTH / 2, HEIGHT / 2 - 40 + i * 40);
      });
    }

    return { play, message, stop: () => (stopped = true) };
  }

  // A seed for a round nobody else has to share
  const randomSeed = () => 1 + Math.floor(Math.random() * 2147483646);

  return { create, randomSeed, ROUND_SECONDS };
})();
