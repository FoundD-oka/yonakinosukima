const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../dist/tricks.js'), 'utf8');
const tricks = vm.runInNewContext(script + '\nportalTricks');
const close = (a, b) => assert.ok(Math.abs(a-b) < 1e-7, `${a} differs from ${b}`);

test('each free-flight segment has constant lateral speed and common downward gravity', () => {
  for (const [name, clip] of Object.entries(tricks.moves)) {
    for (const soft of [false, true]) {
      const plan = tricks.plan(clip, () => 4, 1, soft);
      for (const part of plan.parts.filter(p => p.kind === 'air')) {
        const dt = part.duration / 12;
        for (let i=2; i<=10; i++) {
          const [a,b,c] = [-1,0,1].map(j => tricks.sample(plan, part.start+(i+j)*dt, name));
          close(c.travel-2*b.travel+a.travel, 0);
          close(c.side-2*b.side+a.side, 0);
          close((c.lift-2*b.lift+a.lift)/(dt*dt), -29);
          close(b.press, 0);
        }
      }
    }
  }
});

test('touchdowns plant the body before compressing; bigger drops load it more', () => {
  const plan = tricks.plan(tricks.moves.skip, () => 4, 1, false);
  const loads = [];
  for (const part of plan.parts.filter(p => p.kind === 'contact')) {
    const at = f => tricks.sample(plan, part.start+part.duration*f, 'skip');
    close(at(0).press, 0);
    close(at(.32).lift, 0);
    close(at(.1).travel, at(.95).travel);
    loads.push(at(.32).press);
  }
  assert.ok(loads[0]>loads[1] && loads[1]>loads[2] && loads[2]>0);
});

test('low headroom changes the takeoff impulse or keeps both feet down', () => {
  const jump = room => tricks.plan(tricks.moves.flip, () => room, 1, false);
  const low = jump(.3), air = low.parts[0];
  close(tricks.sample(low, air.duration/2, 'flip').lift, .3);
  assert.ok(air.duration < jump(3).parts[0].duration);
  assert.equal(jump(.02).parts[0].kind, 'creep');
});
