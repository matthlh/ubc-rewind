// Looking down at your own body through your own eyes. Your eyes stay level as you walk, so a body that rises and falls with
// every step would pump towards them and away, and arms at their full swing would wave in your face. No drawing here.
import { lerp, smooth } from '../engine/maths.js'

// How far down you are looking, from 0 to 1. It starts where your raised hands leave the view, and is all the way by the time
// your chest is in it. pitch is in radians, and below zero is down.
export const lookingDown = pitch => smooth(0.4, 0.8, -pitch)

// Metres to lift the whole body, so your shoulders stay as far under your eyes as when you stand. still is how high the hips
// would be standing, now is where this step has them, and moving goes from 0 standing to 1 walking.
export const lift = ({ still, now, moving, calm }) => Math.max(0, still - now) * moving * calm

// How much of their swing your arms keep, and how far the elbows bend, in radians. bend is what the walk or run asks for.
const SWING = 0.3,
  ELBOW = 0.3
export const armSwing = calm => lerp(1, SWING, calm)
export const elbowBend = (bend, calm) => lerp(bend, Math.min(bend, ELBOW), calm)
