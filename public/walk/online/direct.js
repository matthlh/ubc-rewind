// Playing together without a game server: one person's browser runs the lobby (keeper.js) and everyone else connects straight
// to it. The two find each other through a small introduction service, meet/ in the repository, which hears nothing else.
//
// host and join both give a line: the same few things a WebSocket has, so the rest of the game cannot tell the difference.
// If it ends, line.onfail(why) is called first:
//   offline  the introduction service did not answer    away     the host is not there      full, busy  no room
//   blocked  the two browsers found no way through      taken    you opened this lobby again in another window
import { codeOf, passOf } from './codes.js'
import { fair, servers } from './fair.js'
import { keepLobby, SEATS } from './keeper.js'

const LATE = 20000 // ms to connect before giving up
const GATHER = 3000 // ms to look for ways to be reached
const PING = 50000 // ms between signs of life to the introduction service

const setup = message => ({
  iceServers: servers(message.servers),
  iceTransportPolicy: message.hidden ? 'relay' : 'all',
})
const read = e => {
  try {
    return JSON.parse(e.data)
  } catch {
    return {}
  }
}
// Every way this browser can be reached, in one message rather than a dozen.
const gathered = pc =>
  new Promise(done => {
    const check = () => pc.iceGatheringState === 'complete' && done()
    pc.addEventListener('icegatheringstatechange', check)
    setTimeout(done, GATHER)
    check()
  }).then(() => pc.localDescription.sdp)
// A reload or a closed window: tell the other side now, instead of leaving them to work it out.
const leaving = act => {
  addEventListener('pagehide', act)
  return () => removeEventListener('pagehide', act)
}

// url: the introduction service. key: from codes.js, the same one again to reopen a lobby. secret: this browser's own.
export function host({ url, campus, key, secret, paths }) {
  const line = { readyState: 0, bufferedAmount: 0, hosting: true, key }
  const peers = new Set() // a function to end each connection
  let meet = null,
    config = { iceServers: [] },
    voice = { servers: [], hidden: false },
    rooms = null,
    mine = null,
    clock = null,
    wait = 1000,
    over = false

  line.send = text => mine?.hear(text)
  // Ends the lobby. why: what friends are told. Without it they try to connect again, for when the lobby comes back.
  function end(why) {
    if (over) return
    over = true
    line.readyState = 3
    clearInterval(pinging)
    clearTimeout(late)
    stay()
    rooms?.empty(why)
    for (const cut of [...peers]) why ? setTimeout(cut, 1000) : cut()
    clock?.terminate()
    meet?.close()
  }
  line.close = () => end('ended')
  const fail = why => {
    if (over) return
    end()
    line.onfail?.(why)
    line.onclose?.()
  }
  const stay = leaving(() => end())
  const pinging = setInterval(() => meet?.readyState === 1 && meet.send('ping'), PING)
  const late = setTimeout(() => fail('offline'), LATE)

  function introduce() {
    if (over) return
    const ws = (meet = new WebSocket(`${url}/${line.code}`))
    ws.onmessage = e => {
      const message = read(e)
      if (message.t === 'ice') {
        config = setup(message)
        voice = { servers: config.iceServers, hidden: message.hidden === true }
        ws.send(JSON.stringify({ t: 'host', key }))
      } else if (message.t === 'ok') {
        wait = 1000
        if (!rooms) begin()
      } else if (message.t === 'join')
        admit(message).catch(() => ws.send(JSON.stringify({ t: 'no', to: message.from, why: 'away' })))
      else if (message.t === 'no') fail(message.why === 'taken' ? 'taken' : 'offline')
    }
    // Everyone already here stays connected. Only new friends need the service.
    ws.onclose = () => {
      if (over || ws !== meet) return
      setTimeout(introduce, wait)
      wait = Math.min(30000, wait * 2)
    }
  }
  function begin() {
    clearTimeout(late)
    rooms = keepLobby({
      campus,
      code: line.code,
      paths,
      voice: Object.assign(async () => voice, { hidden: voice.hidden }),
    })
    // You are first in, so you are the host. You take part like anyone else, only without a network in between.
    mine = rooms.connect(
      {
        readyState: 1,
        bufferedAmount: 0,
        send: text => queueMicrotask(() => line.onmessage?.({ data: text })),
        close() {},
        terminate() {},
      },
      'host',
    )
    clock = new Worker(new URL('./tick.js', import.meta.url))
    clock.onmessage = rooms.round
    line.readyState = 1
    line.onopen?.()
  }
  async function admit({ from, net, s }) {
    // A few more than there are seats, so whoever is one too many hears that it is full and not that it is broken.
    if (peers.size >= SEATS + 4) return meet.send(JSON.stringify({ t: 'no', to: from, why: 'full' }))
    const pc = new RTCPeerConnection(config)
    let friend = null
    const cut = () => {
      if (!peers.delete(cut)) return
      clearTimeout(slow)
      friend?.gone()
      pc.close()
    }
    const slow = setTimeout(cut, LATE)
    peers.add(cut)
    pc.onconnectionstatechange = () => pc.connectionState === 'failed' && cut()
    pc.ondatachannel = ({ channel }) => {
      if (friend || over) return channel.close()
      clearTimeout(slow)
      friend = rooms.connect(
        {
          get readyState() {
            return channel.readyState === 'open' ? 1 : 3
          },
          get bufferedAmount() {
            return channel.bufferedAmount
          },
          send: text => channel.send(text),
          probe: n => channel.send(JSON.stringify({ t: 'ping', n })),
          // What was just sent still arrives. Then the line goes.
          close() {
            channel.close()
            setTimeout(cut, 2000)
          },
          terminate: cut,
        },
        net,
      )
      channel.onmessage = e => typeof e.data === 'string' && e.data.length <= 8192 && friend.hear(e.data)
      channel.onclose = cut
    }
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: s })
      await pc.setLocalDescription()
      const answer = await gathered(pc)
      meet.send(JSON.stringify({ t: 'answer', to: from, s: answer }))
    } catch (error) {
      cut()
      throw error
    }
  }
  codeOf(key)
    .then(async code => {
      line.code = code
      line.pass = await passOf(secret, code)
      introduce()
    })
    .catch(() => fail('offline'))
  return line
}

export function join({ url, code, secret }) {
  const line = { readyState: 0, bufferedAmount: 0, hosting: false, code },
    hears = fair()
  let meet = null,
    pc = null,
    channel = null,
    answered = false,
    over = false
  function end(why) {
    if (over) return
    over = true
    line.readyState = 3
    clearTimeout(late)
    stay()
    meet?.close()
    // Closing the channel first lets the host know at once.
    channel?.close()
    pc?.close()
    if (!why) return
    line.onfail?.(why)
    line.onclose?.()
  }
  const late = setTimeout(() => end(pc ? 'blocked' : 'offline'), LATE),
    stay = leaving(() => end())
  line.close = () => end()
  line.send = text => channel?.readyState === 'open' && channel.send(text)

  async function offer(message) {
    pc = new RTCPeerConnection(setup(message))
    pc.onconnectionstatechange = () => pc.connectionState === 'failed' && end(line.readyState ? 'lost' : 'blocked')
    channel = pc.createDataChannel('game')
    channel.onopen = () => {
      clearTimeout(late)
      line.readyState = 1
      meet.close()
      line.onopen?.()
    }
    channel.onmessage = e => {
      const good = typeof e.data === 'string' && hears(e.data)
      // The host timing the line. The game has no part in it.
      if (good?.t === 'ping') return line.send(JSON.stringify({ t: 'pong', n: good.n }))
      if (good) line.onmessage?.({ data: JSON.stringify({ ...good, ...(good.t === 'room' && { room: code }) }) })
    }
    channel.onclose = () => end('lost')
    await pc.setLocalDescription()
    const s = await gathered(pc)
    meet.send(JSON.stringify({ t: 'join', s }))
  }
  passOf(secret, code)
    .then(pass => {
      if (over) return
      line.pass = pass
      meet = new WebSocket(`${url}/${code}`)
      meet.onmessage = e => {
        const message = read(e)
        if (message.t === 'ice') offer(message).catch(() => end('blocked'))
        else if (message.t === 'answer') {
          answered = true
          pc.setRemoteDescription({ type: 'answer', sdp: message.s }).catch(() => end('blocked'))
        } else if (message.t === 'no') end(['full', 'busy'].includes(message.why) ? message.why : 'away')
      }
      meet.onclose = () => line.readyState || answered || end('offline')
    })
    .catch(() => end('offline'))
  return line
}
