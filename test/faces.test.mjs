// The drawn faces: which one shows, when they blink, and mouths that move with a voice.
import test from 'node:test'
import assert from 'node:assert/strict'
import { blinking, FACES, faceFor, picture, saying, WHEN } from '../public/walk/people/faces-logic.js'
import { CELL, PICTURES } from '../public/walk/people/faces-shape.js'
import { FACE, style } from '../public/walk/people/limbs-shape.js'
import { makePerson, stroll } from '../public/walk/people/people.js'
import { POSES } from '../public/walk/mods.js'
import make from '../public/walk/people/faces.js'

const STEP = 1 / 60
// The face someone has once they are not in the middle of a blink.
const settle = p => {
  for (let i = 0; i < 60; i++) {
    p.userData.walk(0, STEP)
    if (p.userData.face.eyes !== 'shut') return p.userData.face
  }
  assert.fail('they never opened their eyes')
}

test('standing about is neutral, and so is anything without a face of its own', () => {
  for (const act of ['', 'sit', 'talk', 'phone', 'bike', undefined, 'nonsense', 'constructor'])
    assert.equal(faceFor({ act }), 'neutral', String(act))
})

test('emotes have the face they were given', () => {
  const said = { cheer: 'laughing', jacks: 'laughing', clap: 'happy', dance: 'happy', wave: 'happy', pair: 'happy' }
  for (const [act, face] of Object.entries({ ...said, flex: 'wink', lie: 'asleep' }))
    assert.equal(faceFor({ act }), face, act)
  for (const [act, face] of Object.entries(WHEN)) {
    assert.ok(POSES.includes(act), `${act} is not a pose`)
    assert.ok(FACES[face], face)
  }
})

test('being knocked over beats being pushed, which beats an emote', () => {
  assert.equal(faceFor({ limp: true, startled: 1, act: 'cheer' }), 'dizzy')
  assert.equal(faceFor({ act: 'down' }), 'dizzy')
  assert.equal(faceFor({ startled: 0.4, act: 'cheer' }), 'surprised')
  assert.equal(faceFor({ startled: 0, act: 'cheer' }), 'laughing')
})

test('rock paper scissors: the winner laughs, the loser is sad and a draw is happy', () => {
  assert.equal(faceFor({ act: 'pair', won: 1 }), 'laughing')
  assert.equal(faceFor({ act: 'pair', won: -1 }), 'sad')
  assert.equal(faceFor({ act: 'pair', won: 0 }), 'happy')
})

test('every face is made of pictures that exist, and there is a square for every picture', () => {
  for (const [name, f] of Object.entries(FACES))
    for (const part of ['eyes', 'brows', 'mouth']) assert.ok(f[part] in PICTURES[part], `${name} ${part}`)
  for (const part of Object.values(PICTURES)) assert.ok(Object.keys(part).length <= CELL.cols * CELL.rows)
  // Neutral is all zeros, which is what a body has before anyone writes a face on it.
  for (const part of ['eyes', 'brows', 'mouth'])
    assert.equal(Object.keys(PICTURES[part]).indexOf(FACES.neutral[part]), 0, part)
})

test('people blink every few seconds, for a moment, and not all together', () => {
  for (const seed of [0, 12.5, 99]) {
    let shut = 0,
      times = 0,
      was = false
    for (let t = 0; t < 120; t += STEP) {
      const now = blinking(t, seed)
      shut += now ? STEP : 0
      if (now && !was) times++
      was = now
    }
    assert.ok(times >= 20 && times <= 40, `${times} blinks in two minutes`)
    assert.ok(shut / times > 0.08 && shut / times < 0.25, `${shut / times} s each`)
  }
  const crowd = [...Array(40)].map((_, i) => style(i).seed)
  for (let t = 0; t < 60; t += STEP) assert.ok(crowd.filter(seed => blinking(t, seed)).length < 10, `at ${t}`)
})

test('a shop dummy, which is put there once and never moves again, has its eyes open', () => {
  const dummy = makePerson('dummy')
  dummy.userData.walk(0, 0.016)
  assert.deepEqual(dummy.userData.face, FACES.neutral)
})

test('only open eyes blink', () => {
  const at = [...Array(1200)].map((_, i) => i * STEP).find(t => blinking(t, 3))
  const eyes = act => picture({ act }, at, 3).eyes
  assert.equal(eyes(''), 'shut')
  assert.equal(eyes('clap'), 'shut')
  assert.equal(picture({ startled: 1 }, at, 3).eyes, 'shut')
  assert.equal(eyes('cheer'), 'arcs')
  assert.equal(eyes('flex'), 'wink')
  assert.equal(picture({ limp: true }, at, 3).eyes, 'crosses')
})

test('a talking mouth opens and closes a few times a second, over any face, and goes back', () => {
  for (const act of ['', 'cheer', 'clap', 'lie', 'flex']) {
    const quiet = picture({ act }, 1, 0),
      mouths = []
    for (let t = 0; t < 2; t += STEP) {
      const now = picture({ act, talking: true }, t, 0)
      assert.equal(now.brows, quiet.brows)
      mouths.push(now.mouth)
    }
    const wide = mouths.map(m => m === 'say' || m === 'oh'),
      opened = wide.filter((w, i) => w && !wide[i - 1]).length
    assert.ok(opened >= 4 && opened <= 12, `${act}: opened ${opened} times in two seconds`)
    assert.ok(wide.includes(false), `${act}: it closes too`)
    assert.equal(picture({ act }, 3, 0).mouth, quiet.mouth)
  }
  // A mouth that is open already has to close to look like it is talking.
  assert.equal(FACES.laughing.mouth, 'laugh')
  for (let t = 0; t < 3; t += STEP) assert.notEqual(saying('laugh', t), 'laugh')
})

test('your face follows what you do, and goes back afterwards', () => {
  const p = makePerson(3),
    calm = settle(p)
  assert.deepEqual(calm, FACES.neutral)
  p.userData.pose('cheer')
  assert.deepEqual(settle(p), FACES.laughing)
  p.userData.pose('lie')
  p.userData.walk(0, STEP)
  assert.deepEqual(p.userData.face, FACES.asleep)
  p.userData.pose('')
  assert.deepEqual(settle(p), calm)
})

test('someone knocked over is dizzy at once, though nobody walks them while they are down', () => {
  const p = makePerson(3)
  p.userData.walk(0, STEP)
  p.userData.limp = true
  assert.deepEqual(p.userData.face, FACES.dizzy)
  p.userData.limp = false
  assert.deepEqual(settle(p), FACES.neutral)
})

test('a push that leaves you standing is a surprise for about a second', () => {
  const p = makePerson(3)
  p.userData.startle()
  assert.deepEqual(settle(p), FACES.surprised)
  for (let t = 0; t < 1.1; t += STEP) p.userData.walk(0, STEP)
  assert.deepEqual(settle(p), FACES.neutral)
})

test('surprise wears off while you are not looking, and one from before you looked still shows', () => {
  const p = makePerson(3),
    pass = (seconds, seen) => {
      for (let t = 0; t < seconds; t += STEP) stroll(p, 0, STEP, 9, seen)
    }
  p.userData.startle()
  pass(5, false)
  pass(STEP, true)
  assert.equal(p.userData.startled, 0)
  // Pushed after a long time out of view, and seen straight away.
  pass(5, false)
  p.userData.startle()
  pass(STEP, true)
  assert.ok(p.userData.startled > 0.9, `${p.userData.startled} s left`)
})

test('a new expression changes no shapes and nothing else about them', () => {
  const p = makePerson(3)
  p.userData.walk(0, STEP)
  const meshes = p.children.filter(m => m.isSkinnedMesh),
    shapes = meshes.map(m => m.geometry),
    { skeleton } = meshes[0],
    before = skeleton.boneMatrices.slice()
  p.userData.limp = true
  assert.deepEqual(
    meshes.map(m => m.geometry),
    shapes,
  )
  const changed = [...skeleton.boneMatrices.keys()].filter(i => skeleton.boneMatrices[i] !== before[i])
  assert.ok(changed.length && changed.every(i => i >= FACE * 4 && i < FACE * 4 + 3), changed.join())
  // Putting a costume on, or a new look, leaves the face as it is.
  p.userData.dress('+goose')
  p.userData.become(9)
  assert.deepEqual(p.userData.face, FACES.dizzy)
  assert.equal(skeleton.boneMatrices[FACE * 4], Object.keys(PICTURES.eyes).indexOf('crosses'))
})

test('whoever you can hear talking has a moving mouth, and it stops with them', () => {
  const body = makePerson(1),
    friend = makePerson(2),
    heard = new Set(),
    game = {
      body,
      lobby: { id: 'me' },
      others: { people: new Map([['friend', { body: friend }]]) },
      crowd: new Set(),
      voice: { listening: true, talking: id => heard.has(id) },
    },
    mod = make(game)
  mod.update(STEP)
  assert.deepEqual([body.userData.talking, friend.userData.talking], [false, false])
  heard.add('friend')
  mod.update(STEP)
  assert.deepEqual([body.userData.talking, friend.userData.talking], [false, true])
  heard.add('me').delete('friend')
  mod.update(STEP)
  assert.deepEqual([body.userData.talking, friend.userData.talking], [true, false])
  // voice.js stops keeping track once you turn hearing people off, so whoever was talking then still counts as talking.
  heard.add('friend')
  game.voice.listening = false
  mod.update(STEP)
  assert.deepEqual([body.userData.talking, friend.userData.talking], [false, false])
  // Without a server there is no voice and no lobby.
  delete game.voice
  delete game.lobby
  mod.update(STEP)
  assert.deepEqual([body.userData.talking, friend.userData.talking], [false, false])
})

test('who won rock paper scissors comes from the two hands on show, whoever is playing', () => {
  const [body, friend, student, stranger, walker] = [1, 2, 3, 4, 5].map(i => makePerson(i)),
    game = {
      body,
      others: { people: new Map([['friend', { body: friend }]]) },
      crowd: new Set([student, stranger, walker].map(b => ({ body: b }))),
    },
    mod = make(game),
    show = (b, x, z, sign) => {
      b.position.set(x, 0, z)
      b.userData.pair = { sign }
    },
    won = () => [body, friend, student, stranger, walker].map(b => b.userData.won)
  // You and a student, with another two playing right next to you and somebody walking past.
  show(body, 0, 0, 0) // rock
  show(student, 0, 1.12, 2) // scissors
  show(friend, 1.6, 0, 1) // paper
  show(stranger, 1.6, 1.12, 1) // paper
  walker.position.set(0.3, 0, 0.3)
  mod.update(STEP)
  assert.deepEqual(won(), [1, 0, -1, 0, 0])
  // The hands go down again.
  for (const b of [body, student, friend, stranger]) b.userData.pair.sign = null
  mod.update(STEP)
  assert.deepEqual(won(), [0, 0, 0, 0, 0])
  // Nobody near enough to be playing with.
  show(body, 0, 0, 0)
  show(friend, 9, 0, 2)
  mod.update(STEP)
  assert.deepEqual(won(), [0, 0, 0, 0, 0])
})
