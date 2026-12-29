// What every answer of the server needs: a way to say no, and a way to read what was sent.
import { MAX_UPLOAD } from '../public/lib.js'

const TOO_BIG = 'That file is over 60 MB. Trim the clip and try again.'
const TOO_BUSY = 'A lot of people are adding things right now. Try again in a minute.'

// Thrown anywhere while answering. app.mjs turns it into that status, with the message for the visitor.
export class Problem extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function locate(asked) {
  try {
    const url = new URL(asked, 'http://localhost')
    return { path: decodeURIComponent(url.pathname), query: url.searchParams }
  } catch {
    throw new Problem(400, 'That address does not make sense.')
  }
}

// The whole of an upload. Past the limit the rest is read and dropped, so the browser stays to hear why.
export function receive(req, take, most = MAX_UPLOAD, tooBig = TOO_BIG) {
  if (Number(req.headers['content-length'] || 0) > most) throw new Problem(413, tooBig)
  return new Promise((done, fail) => {
    let chunks = [],
      size = 0
    const refuse = problem => {
      chunks = null
      fail(problem)
    }
    req.on('data', c => {
      if (!chunks) return
      size += c.length
      if (size > most) return refuse(new Problem(413, tooBig))
      if (!take(c.length)) return refuse(new Problem(503, TOO_BUSY))
      chunks.push(c)
    })
    req.on('end', () => chunks && done(Buffer.concat(chunks)))
    req.on('error', () => fail(new Problem(400, 'The form did not arrive in one piece. Try again.')))
  })
}
