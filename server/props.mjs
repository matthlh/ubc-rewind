// The things a group shares, with the campus paths read from disk. The rules are in public/walk/online/props.js.
import { readFileSync } from 'node:fs'
import { Props as Rules } from '../public/walk/online/props.js'
import { Ways } from '../public/walk/play/carry-logic.js'

let ways
const paths = () => {
  try {
    return (ways ??= new Ways(JSON.parse(readFileSync(new URL('../public/campuses/ubcv.paths.json', import.meta.url)))))
  } catch {
    return null
  }
}
export class Props extends Rules {
  constructor(now) {
    super(now, paths)
  }
}
