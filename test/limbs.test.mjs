import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { makePerson, RIG, stroll } from '../public/walk/people/people.js'
import { style } from '../public/walk/people/limbs-shape.js'
import { POSES } from '../public/walk/mods.js'
import { JOG, RUN, WALK } from '../public/walk/people/pace.js'
import makeLimbs from '../public/walk/people/limbs.js'
import { ANGLE } from '../public/walk/people/view-logic.js'
import { FIVE, hands, momentOf, outside, OWN_WIND, room, shoulder, stand } from '../public/walk/people/pairs-logic.js'

const FRAME = 1 / 60,
  at = (bone, x = 0, y = 0, z = 0) => bone.localToWorld(new THREE.Vector3(x, y, z))
const run = (p, speed, seconds, dt = FRAME) => {
  for (let t = 0; t < seconds; t += dt) p.userData.walk(speed, dt)
  p.updateMatrixWorld(true)
}
const wear = test => {
  for (let look = 0; look < 5000; look++) if (test(style(look))) return look
  assert.fail('nobody dresses like that')
}

test('a person has every joint, stands on the ground and is about 1.8 m tall', () => {
  for (const look of [0, 7, 99999]) {
    const p = makePerson(look),
      b = p.userData.bones
    for (const name of [
      'all',
      'armL',
      'foreL',
      'armR',
      'foreR',
      'thighL',
      'shinL',
      'thighR',
      'shinR',
      'hips',
      'chest',
      'head',
      'handL',
      'handR',
      'footL',
      'footR',
    ])
      assert.ok(b[name]?.isObject3D, name)
    run(p, 0, 1)
    const box = new THREE.Box3().setFromObject(p, true)
    assert.ok(Math.abs(box.min.y) < 0.02, `soles at ${box.min.y}`)
    assert.ok(box.max.y > 1.66 && box.max.y < 1.93, `top at ${box.max.y}`)
    // Left is -x, and they face -z: toes are ahead of heels.
    assert.ok(at(b.armL).x < 0 && at(b.toeL).z < at(b.footL).z)
  }
})

test('the same look always gives the same person, and there is a real mix of clothes', () => {
  assert.deepEqual(style(1234), style(1234))
  const seen = { top: new Set(), bottom: new Set(), hair: new Set(), hat: new Set(), bag: new Set() }
  for (let i = 0; i < 400; i++) {
    const s = style(i)
    for (const k in seen) seen[k].add(s[k])
  }
  assert.deepEqual(
    Object.values(seen).map(s => s.size),
    [4, 4, 7, 3, 2],
  )
})

test('people share shapes and materials, and clearing one away leaves the rest alone', () => {
  const a = makePerson(5),
    b = makePerson(5),
    c = makePerson(6),
    meshes = p => p.children.filter(m => m.isSkinnedMesh)
  assert.equal(meshes(a).length, 2)
  for (const i of [0, 1]) {
    assert.equal(meshes(a)[i].geometry, meshes(b)[i].geometry)
    assert.equal(meshes(a)[i].material, meshes(c)[i].material)
  }
  assert.notEqual(meshes(a)[0].skeleton, meshes(b)[0].skeleton)
  let freed = 0
  for (const m of meshes(a)) {
    m.geometry.addEventListener('dispose', () => freed++)
    m.geometry.dispose()
    m.material.dispose()
  }
  assert.equal(freed, 0)
})

test('feet stay on the ground and do not slide when walking, jogging and running', () => {
  for (const speed of [1.4, 2.6, WALK, JOG, RUN]) {
    const p = makePerson(3),
      b = p.userData.bones,
      dt = 1 / 240
    run(p, speed, 1.5)
    let low = 9,
      slide = 0,
      planted = 0,
      before = null,
      steps = 0,
      wasDown = false
    for (let i = 0; i < 480; i++) {
      p.userData.walk(speed, dt)
      p.updateMatrixWorld(true)
      const toe = at(b.toeL),
        heel = at(b.footL, 0, -0.085, 0.06),
        down = toe.y < 0.024
      low = Math.min(low, toe.y - 0.02, heel.y)
      if (down && before) {
        slide += Math.abs((toe.z - before.z) / dt - speed)
        planted++
      }
      if (down && !wasDown) steps++
      wasDown = down
      before = down ? toe : null
    }
    assert.ok(low > -0.03, `${speed} m/s: foot ${low} under the ground`)
    assert.ok(planted > 60 && slide / planted < speed * 0.08, `${speed} m/s: slides ${slide / planted}`)
    assert.ok(steps >= 1 && steps <= 5, `${speed} m/s: ${steps} steps in two seconds`)
  }
})

test('the pace you walk at looks like an easy jog, and running is still a run', () => {
  const look = speed => {
    const p = makePerson(3),
      b = p.userData.bones,
      dt = 1 / 240,
      hips = [],
      elbows = []
    run(p, speed, 2)
    let steps = 0,
      wasDown = true
    for (let i = 0; i < 240 * 5; i++) {
      p.userData.walk(speed, dt)
      p.updateMatrixWorld(true)
      const down = at(b.toeL).y < 0.024
      if (down && !wasDown) steps++
      wasDown = down
      hips.push(at(b.hips).y)
      elbows.push(at(b.foreR).z)
    }
    const range = list => Math.max(...list) - Math.min(...list)
    return { steps: (steps * 2) / 5, bounce: range(hips), swing: range(elbows) }
  }
  const jog = look(WALK),
    flat = look(RUN)
  // An easy jog is about 150 to 165 steps a minute. It was over 180.
  assert.ok(jog.steps >= 2.3 && jog.steps <= 2.8, `${jog.steps} steps a second`)
  assert.ok(jog.bounce > 0.05 && jog.bounce < 0.13, `bounces ${jog.bounce} m`)
  assert.ok(flat.steps > jog.steps * 1.4 && flat.swing > jog.swing * 1.3, `${flat.steps} steps, swings ${flat.swing} m`)
})

test('every pose can be struck, standing or moving, and lets go again', () => {
  for (const look of [wear(s => s.bag), wear(s => !s.bag)])
    for (const speed of [0, 2.6]) {
      for (const name of POSES) {
        const p = makePerson(look),
          plain = makePerson(look),
          b = p.userData.bones
        p.userData.pose(name)
        assert.equal(p.userData.act, name)
        run(p, speed, 2)
        run(plain, speed, 2)
        for (const k in b) assert.ok([...b[k].quaternion, ...b[k].position].every(Number.isFinite), `${name} ${k}`)
        const box = new THREE.Box3().setFromObject(p, true)
        assert.ok(box.min.y > -0.06 && box.min.y < 0.4, `${name} at ${speed}: lowest point ${box.min.y}`)
        p.userData.pose('')
        run(p, speed, 1.2)
        run(plain, speed, 1.2)
        for (const k in b)
          assert.ok(
            b[k].quaternion.angleTo(plain.userData.bones[k].quaternion) < 0.02 &&
              b[k].position.distanceTo(plain.userData.bones[k].position) < 0.01,
            `${name} at ${speed} left ${k} bent`,
          )
      }
    }
})

test('poses blend instead of snapping', () => {
  const p = makePerson(3),
    b = p.userData.bones,
    was = {}
  run(p, 0, 1)
  for (const name of ['wave', 'bike', 'sit', 'dance', 'down', '', 'scooter', 'board', 'cheer', '']) {
    p.userData.pose(name)
    for (let i = 0; i < 50; i++) {
      for (const k in b) (was[k] ??= new THREE.Quaternion()).copy(b[k].quaternion)
      p.userData.walk(0, FRAME)
      for (const k in b)
        assert.ok(b[k].quaternion.angleTo(was[k]) < 0.7, `${name} snapped ${k} by ${b[k].quaternion.angleTo(was[k])}`)
    }
  }
})

test('a push shoves both palms forward once', () => {
  const p = makePerson(3),
    b = p.userData.bones,
    reach = []
  run(p, 0, 1)
  p.userData.pose('push')
  for (let i = 0; i < 90; i++) {
    p.userData.walk(0, FRAME)
    p.updateMatrixWorld(true)
    reach.push(Math.max(at(b.handL).z, at(b.handR).z))
  }
  const far = reach.indexOf(Math.min(...reach)) * FRAME
  assert.ok(Math.min(...reach) < -0.5 && far > 0.12 && far < 0.4, `reached ${Math.min(...reach)} at ${far}`)
  assert.ok(reach.slice(50).every(z => z > -0.2))
})

test('hands and feet land on the rides, whoever is riding', () => {
  const near = (point, [x, y, z], room, what) =>
    assert.ok(
      point.distanceTo(new THREE.Vector3(x, y, z)) < room,
      `${what}: ${point.toArray().map(v => v.toFixed(3))} is not ${[x, y, z]}`,
    )
  for (const look of [1, 2, 3, 40, 57]) {
    for (const ride of ['bike', 'scooter']) {
      const p = makePerson(look),
        b = p.userData.bones,
        [x, y, z] = RIG[ride].grips
      p.userData.pose(ride)
      run(p, 5, 2.13)
      near(at(b.handL, 0.022, -0.078), [-x, y, z], 0.05, `${ride} left hand`)
      near(at(b.handR, -0.022, -0.078), [x, y, z], 0.05, `${ride} right hand`)
      if (ride === 'bike')
        for (const [side, foot, turn] of [
          [-1, b.footL, 0],
          [1, b.footR, Math.PI],
        ]) {
          const a = p.userData.pedal + turn,
            {
              pedals: [px, py, pz],
              crank,
            } = RIG.bike
          near(
            at(foot, 0, -0.085, -0.115),
            [side * px, py + Math.sin(a) * crank, pz - Math.cos(a) * crank],
            0.05,
            'pedal',
          )
        }
      else for (const foot of [b.footL, b.footR]) assert.ok(Math.abs(at(foot, 0, -0.085).y - RIG.scooter.deck) < 0.02)
    }
  }
})

test('pedals turn forwards, and stop when the ride says so', () => {
  const p = makePerson(3),
    b = p.userData.bones
  p.userData.pose('bike')
  p.userData.crank = Math.PI / 2
  run(p, 5, 1)
  const top = at(b.toeL)
  run(p, 5, 0.5)
  assert.ok(at(b.toeL).distanceTo(top) < 0.01, 'feet hold still while coasting')
  delete p.userData.crank
  run(p, 5, FRAME)
  assert.ok(p.userData.pedal < Math.PI / 2 && at(b.toeL).z < top.z - 0.01, 'a foot at the top moves ahead')
})

test('while limp the joints belong to someone else, then the body eases back', () => {
  const p = makePerson(3),
    b = p.userData.bones,
    was = new THREE.Quaternion()
  run(p, 2.6, 1)
  p.userData.limp = true
  assert.ok(
    b.hips.quaternion.angleTo(new THREE.Quaternion()) < 1e-6 &&
      b.chest.quaternion.angleTo(new THREE.Quaternion()) < 1e-6,
  )
  b.armL.rotation.set(2, 0.3, 1)
  b.all.rotation.x = 1.4
  b.all.position.y = 0.1
  run(p, 2.6, 0.5)
  assert.ok(Math.abs(b.armL.rotation.x - 2) < 1e-6 && Math.abs(b.all.rotation.x - 1.4) < 1e-6)
  p.userData.limp = false
  for (let i = 0; i < 60; i++) {
    was.copy(b.all.quaternion)
    p.userData.walk(0, FRAME)
    assert.ok(b.all.quaternion.angleTo(was) < 0.15)
  }
  assert.ok(b.all.quaternion.angleTo(new THREE.Quaternion()) < 1e-3 && b.all.position.length() < 1e-3)
})

test('jumping bends the legs, landing gives, and it all settles', () => {
  const p = makePerson(3),
    b = p.userData.bones
  run(p, 0, 1)
  const still = b.hips.position.y
  let up = 0,
    v = 4.3,
    bent = 0,
    low = 9
  while ((up += (v -= 12 * FRAME) * FRAME) > 0) {
    p.userData.up = up
    p.userData.walk(0, FRAME)
    bent = Math.min(bent, b.shinL.rotation.x)
  }
  p.userData.up = 0
  for (let i = 0; i < 90; i++) {
    p.userData.walk(0, FRAME)
    low = Math.min(low, b.hips.position.y)
  }
  assert.ok(bent < -0.5, `knees ${bent}`)
  assert.ok(still - low > 0.02 && still - low < 0.2, `gave ${still - low}`)
  assert.ok(Math.abs(b.hips.position.y - still) < 0.02)
})

test('an emote starts when asked, moving stops it, and rides are never interrupted', () => {
  const body = makePerson(3),
    camera = new THREE.PerspectiveCamera(),
    me = { act: '', third: false, up: 0, pitch: 0, yaw: 0, pos: new THREE.Vector3() }
  const game = { THREE, me, body, camera, phone: false, $: () => null, el: () => null },
    mod = makeLimbs(game)
  const frame = (f = 0) => {
    mod.move(FRAME, { f, s: 0, run: false, jump: false })
    body.position.set(0, 0, 0)
    body.userData.walk(0, FRAME)
    camera.position.set(0, 1.66, 0)
    mod.camera(FRAME)
    body.updateMatrixWorld(true)
    mod.update(FRAME, 0)
  }
  frame()
  assert.ok(body.visible)
  assert.equal(body.userData.head.material.colorWrite, false)
  assert.equal(mod.key, undefined, 'emotes are in the wheel, not on number keys')
  assert.ok(game.emote('dance'))
  assert.equal(me.act, 'dance')
  frame()
  assert.equal(body.userData.act, 'dance')
  frame(1)
  assert.equal(me.act, '')
  frame()
  game.emote('wave')
  for (let i = 0; i < 200; i++) frame()
  assert.equal(me.act, '', 'a wave ends by itself')
  me.act = 'bike'
  assert.equal(game.emote('sit'), false)
  frame(1)
  assert.equal(me.act, 'bike')
  me.act = ''
  me.third = true
  frame()
  camera.position.set(0, 1.8, 3)
  mod.update(FRAME, 0)
  assert.notEqual(body.userData.head.material.colorWrite, false)
})

test('looking around in first person never cuts into your own body', () => {
  const v = new THREE.Vector3(),
    worst = []
  for (const look of [
    wear(s => s.top === 'coat'),
    wear(s => s.top === 'hoodie' && s.bag),
    wear(s => s.top === 'jacket' && !s.slight),
    wear(s => s.top === 'tee'),
  ]) {
    const body = makePerson(look),
      camera = new THREE.PerspectiveCamera(66, 1.6, 0.2, 100),
      me = { act: '', third: false, up: 0, pitch: 0, yaw: 0, pos: new THREE.Vector3() }
    const mod = makeLimbs({ THREE, me, body, camera, phone: false, $: () => null, el: () => null }),
      mesh = body.children.find(m => m.isSkinnedMesh)
    for (const [act, speed] of [
      ['', 0],
      ['', WALK],
      ['', RUN],
      ['bike', 5],
      ['scooter', 5],
      ['board', 5],
      ['sit', 0],
      ['push', 0],
      ['push', WALK],
      ['point', 0],
      ['holding', 0],
      ['holding', WALK],
    ])
      for (const pitch of [0.3, 0, -0.5, -0.9, -1.35]) {
        me.act = act === 'holding' ? '' : act
        body.userData.holding = act === 'holding' ? 1 : 0
        me.pitch = pitch
        for (let i = 0; i < 97; i++) {
          body.position.set(0, 0, 0)
          body.userData.walk(speed, FRAME)
          camera.position.set(0, 1.66, 0)
          camera.rotation.set(pitch, 0, 0, 'YXZ')
          mod.camera(FRAME)
          body.updateMatrixWorld(true)
          mod.update(FRAME, 0)
        }
        camera.updateMatrixWorld(true)
        mesh.skeleton.update()
        let cut = 0
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
          const d = -v.z,
            h = d * Math.tan((33 * Math.PI) / 180)
          if (d > 0 && d < 0.2 && Math.abs(v.y) < h && Math.abs(v.x) < h * 1.6) cut++
        }
        if (cut) worst.push(`${style(look).top} ${act || speed} looking ${pitch}: ${cut}`)
      }
  }
  assert.deepEqual(worst, [])
})

// Looking level through your own eyes. Gives where a point on a hand is on the screen: x and y from -1 to 1, and metres ahead.
function throughEyes(look) {
  const body = makePerson(look),
    camera = new THREE.PerspectiveCamera(ANGLE.wide, 1.6, 0.05, 100),
    me = { act: '', third: false, up: 0, pitch: 0, yaw: 0, pos: new THREE.Vector3() },
    mod = makeLimbs({ THREE, me, body, camera, phone: false, $: () => null, el: () => null })
  return {
    me,
    body,
    frame(speed = 0) {
      body.position.set(0, 0, 0)
      body.userData.walk(speed, FRAME)
      camera.position.set(0, 1.66, 0)
      camera.rotation.set(0, 0, 0)
      mod.camera(FRAME)
      body.updateMatrixWorld(true)
      camera.updateMatrixWorld(true)
    },
    see(down = 0.17, name = 'handR') {
      const v = at(body.userData.bones[name], 0, -down).applyMatrix4(camera.matrixWorldInverse),
        ahead = -v.z,
        { x, y } = v.applyMatrix4(camera.projectionMatrix)
      return { x, y, ahead }
    },
    // The nearest any of your forearms and hands is to your eye.
    nearest() {
      let m = Infinity
      for (const side of 'LR')
        for (let k = 0; k <= 1; k += 0.1)
          for (const [name, long] of [
            ['fore', 0.26],
            ['hand', 0.17],
          ])
            m = Math.min(m, at(body.userData.bones[name + side], 0, -long * k).distanceTo(camera.position))
      return m
    },
  }
}
const onScreen = ({ x, y, ahead }, what) =>
  assert.ok(ahead > 0.2 && Math.abs(x) < 0.9 && y > -0.75 && y < 0.9, `${what}: ${x}, ${y}, ${ahead} m ahead`)
const most = (slight, better) => {
  let best = 0
  for (let look = 0; look < 5000; look++) {
    const s = style(look)
    if (s.slight === slight && (style(best).slight !== slight || better(s.tall, style(best).tall))) best = look
  }
  return best
}
const SHORT = most(true, (a, b) => a < b),
  TALL = most(false, (a, b) => a > b)

test('you see your own hand, however tall your body is', () => {
  const seen = {}
  for (const [who, look] of [
    ['short', SHORT],
    ['tall', TALL],
  ]) {
    for (const [what, holding] of [
      ['holding', 1],
      ['holding a ball', 2],
    ])
      for (const speed of [0, WALK]) {
        const { body, frame, see } = throughEyes(look)
        body.userData.holding = holding
        for (let i = 0; i < 90; i++) frame(speed)
        onScreen(see(), `${who}, ${what} at ${speed}`)
        seen[`${who} ${what} ${speed}`] = see().y
      }
    for (const act of ['push', 'point']) {
      const { me, frame, see } = throughEyes(look)
      for (let i = 0; i < 30; i++) frame()
      me.act = act
      // A push is all the way out from 0.15 to 0.3 s.
      for (let i = 0; i < (act === 'push' ? 14 : 60); i++) frame()
      onScreen(see(), `${who}, ${act}`)
      if (act === 'push') onScreen(see(0.17, 'handL'), `${who}, ${act} left`)
      seen[`${who} ${act}`] = see().y
    }
    for (const speed of [WALK, JOG, RUN]) {
      const { frame, see } = throughEyes(look)
      for (let i = 0; i < 90; i++) frame(speed)
      let shown = 0
      for (let i = 0; i < 90; i++) {
        frame(speed)
        const { x, y, ahead } = see(0.1)
        if (ahead > 0.18 && Math.abs(x) < 1 && Math.abs(y) < 1) shown++
      }
      assert.ok(shown > 6, `${who}: a hand swings into view ${shown} frames of 90 at ${speed}`)
    }
  }
  for (const k in seen)
    if (k.startsWith('short'))
      assert.ok(Math.abs(seen[k] - seen[k.replace('short', 'tall')]) < 0.2, `${k} is much the same for both`)
})

test('the hand you hold up for a high five is in your own view', () => {
  for (const look of [SHORT, TALL]) {
    const { me, body, frame, see, nearest } = throughEyes(look),
      spot = stand({ x: 0, z: 0, yaw: 0 }, 'a', room({ kind: FIVE })),
      pose = (stage, t) => {
        body.userData.pair = outside(hands({ kind: FIVE, stage, t }, 0, 0, { wind: OWN_WIND }), 0, {
          x: -spot.x,
          y: shoulder(body),
          z: -spot.z,
        })
        frame()
      }
    me.act = 'pair'
    for (let t = 0; t < 1.5; t += FRAME) pose('near', t)
    onScreen(see(0.07), 'palm, waiting')
    onScreen(see(), 'fingers, waiting')
    for (let t = 0; t <= momentOf(FIVE) + 0.1; t += FRAME) {
      pose('act', t)
      onScreen(see(0.07), `palm at ${t}`)
      onScreen(see(), `fingers at ${t}`)
      assert.ok(nearest() > 0.28, `${nearest()} m from your eye at ${t}`)
    }
    onScreen(see(0.07), 'palm, just after the slap')
  }
})

// The camera cuts away anything nearer than 0.2 m, and an arm is thick.
test('your arms never come near enough to your eyes to be cut open', () => {
  for (const look of [SHORT, TALL])
    for (const speed of [0, WALK, JOG, RUN])
      for (const wait of [0, 5, 10, 15]) {
        const { me, frame, see, nearest } = throughEyes(look),
          go = (frames, what) => {
            for (let i = 0; i < frames; i++) {
              frame(speed)
              assert.ok(nearest() > 0.28, `${look} ${what} at ${speed}: ${nearest()} m`)
            }
          }
        go(120 + wait, 'moving')
        me.act = 'push'
        go(6, 'push')
        for (const hand of ['handR', 'handL']) onScreen(see(0.17, hand), 'hands come up before they go out')
        go(3, 'push')
        assert.ok(Math.abs(see(0.1).x) < 0.25 && Math.abs(see(0.1, 'handL').x) < 0.25, 'and land in the middle')
        go(40, 'push')
      }
})

test('what you hold bobs a little when you run, and no more', () => {
  for (const look of [SHORT, TALL])
    for (const holding of [1, 2]) {
      const { body, frame, see } = throughEyes(look),
        seen = []
      body.userData.holding = holding
      for (let i = 0; i < 180; i++) {
        frame(RUN)
        if (i > 100) seen.push(see(0.07).y)
      }
      assert.ok(Math.max(...seen) - Math.min(...seen) < 0.12, `${look} ${holding}`)
      for (let i = 1; i < seen.length; i++)
        assert.ok(Math.abs(seen[i] - seen[i - 1]) < 0.03, `${look} ${holding} jumps`)
    }
})

test('further off you get a rougher shape in one piece, and the full one again up close', () => {
  const p = makePerson(5),
    [body, head] = p.children.filter(m => m.isSkinnedMesh),
    full = body.geometry,
    corners = g => g.index.count
  stroll(p, 1.4, FRAME, 11 * 11)
  assert.equal(body.geometry, full)
  stroll(p, 1.4, FRAME, 13 * 13)
  assert.ok(corners(body.geometry) < (corners(full) + corners(head.geometry)) * 0.4)
  assert.equal(head.visible, false)
  body.geometry.computeBoundingBox()
  const { min, max } = body.geometry.boundingBox
  assert.ok(Math.abs(min.y) < 0.03 && max.y > 1.7 && max.y < 2.1, `${min.y} to ${max.y}`)
  for (const v of body.geometry.getAttribute('position').array) assert.ok(Number.isFinite(v))
  stroll(p, 1.4, FRAME, 11 * 11)
  assert.equal(head.visible, false, 'it does not flicker at the edge')
  stroll(p, 1.4, FRAME, 9 * 9)
  assert.equal(body.geometry, full)
  assert.equal(head.visible, true)
})
