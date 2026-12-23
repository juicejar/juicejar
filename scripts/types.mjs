// Writes the hints that code editors show while you type: a .d.ts file for each library file.
// The effects describe themselves, so a new effect needs no work here.
// The rest is written by hand. When the core or an adapter changes, change it here too.
import { explain, exportName } from './bundle.mjs'

const CORE = `/** A place in your game, in pixels. y points down. */
export interface Point {
  x: number
  y: number
}

/** A setting that is a number. */
export interface NumberSetting {
  /** What it is when you leave it out. */
  value: number
  min: number
  max: number
  /** How far one step of a slider goes. */
  step?: number
  /** One short sentence for people. */
  about?: string
  /** For angles. Past the end it starts at the beginning again, so -90 works too. */
  wrap?: boolean
}

/** A setting that is a color like '#ff8800', a text, or true or false. */
export interface OtherSetting {
  /** What it is when you leave it out. */
  value: string | boolean
  /** One short sentence for people. */
  about?: string
}

/** One thing to draw. Positions are pixels from the middle of the effect, and y points down. */
export interface Shape {
  // "string & {}" lets you build a shape in a helper first. Editors still suggest the four kinds.
  kind: 'circle' | 'ring' | 'rect' | 'text' | (string & {})
  x?: number
  y?: number
  /** Width and height in one. For a text it is the height of the letters. */
  size?: number
  width?: number
  height?: number
  /** Radians. */
  angle?: number
  /** Like '#ff8800'. */
  color?: string
  /** 0 is invisible, 1 is solid. */
  alpha?: number
  /** Only for a ring. */
  thickness?: number
  /** Only for a text. */
  text?: string | number
  /** Only for a text: the color around the letters. */
  outline?: string
}

/** How a target is drawn: moved, squashed or colored. */
export interface Look {
  x: number
  y: number
  /** Radians. */
  angle: number
  scaleX: number
  scaleY: number
  tint: string
  /** 0 is its own color, 1 is only the tint. */
  tintAlpha: number
}

/** What an effect looks like at one moment. Leave out what it does not change. */
export interface Frame {
  /** Things to draw at the place the effect was played. */
  shapes?: Shape[]
  /** Moves the whole screen. zoom: 0.05 is 5% closer, and angle is in radians. */
  camera?: { x?: number; y?: number; angle?: number; zoom?: number }
  /** Covers the screen in a color. Once per effect at most. */
  flash?: { color?: string; alpha: number }
  /** Changes how the target is drawn. */
  target?: Partial<Look>
}

export interface EffectInfo {
  /** Small letters and dashes, for example 'ice-burst'. */
  readonly name: string
  readonly title?: string
  /** What it looks like, in one short sentence. */
  readonly about?: string
  /** The GitHub name of the person who made it. */
  readonly author?: string
  /** How the website shows it. */
  readonly demo?: 'hit' | 'break' | 'jump' | 'collect'
  /** How long it takes, in milliseconds. */
  readonly duration: number
}

/** An effect for juice.play(). Settings is what you can change about it. */
export interface Effect<Settings = {}> extends EffectInfo {
  /** 'game' stands still while an effect freezes the game, 'real' goes on. */
  readonly clock: 'game' | 'real'
  /** Every setting with its default and its limits. */
  readonly params: { readonly [Name in keyof Settings]-?: Settings[Name] extends number | undefined ? NumberSetting : OtherSetting }
  frame(t: number, info: { u: number; params: Settings; state: any; to: Point | null }): Frame | void
}

/** What you can change about an effect, for example SettingsOf<typeof explosion>. */
export type SettingsOf<Played> = Played extends Effect<infer Settings> ? (unknown extends Settings ? any : Settings) : never

/** The settings as an effect gets them. Each one is filled in. */
export type Values<Params> = {
  readonly [Name in keyof Params]: Params[Name] extends { value: number } ? number : Params[Name] extends { value: boolean } ? boolean : string
}

/** random() is 0 to 1, random(5) is 0 to 5, random(2, 5) is 2 to 5. */
export type Random = (a?: number, b?: number) => number

/** What you write to make your own effect. */
export interface EffectCode<Params, State> extends EffectInfo {
  /** 'game' stands still while an effect freezes the game, 'real' goes on. Default 'game'. */
  clock?: 'game' | 'real'
  /** Everything people can change. */
  params?: Params
  /** Runs once at the start. Pick your random numbers here, never in frame. */
  setup?(info: { params: Values<Params>; to: Point | null; random: Random }): State
  /** Gives back what it looks like right now. t is milliseconds since the start, u goes from 0 to 1. */
  frame(t: number, info: { u: number; params: Values<Params>; state: State; to: Point | null }): Frame | void
  /** The speed of the game: 0 is frozen, 1 is normal. */
  time?(t: number, info: { params: Values<Params>; state: State; to: Point | null }): number
}

/** Makes your own effect. You can play it like the others. */
export function defineEffect<Params extends Record<string, NumberSetting | OtherSetting> = {}, State = undefined>(
  effect: EffectCode<Params, State>,
): Effect<{ -readonly [Name in keyof Params]?: Params[Name] extends { value: number } ? number : Params[Name] extends { value: boolean } ? boolean : string | number }>

/** Where an effect plays. */
export interface Place {
  /** Pixels from the left. */
  x?: number
  /** Pixels from the top. */
  y?: number
  /** Instead of x and y: anything that has them, for example your enemy. */
  at?: Point
  /** Where things fly to, for example your score. */
  to?: Point
  /** The thing that is moved, squashed or colored. */
  target?: unknown
}

/** An effect that was played. */
export interface Run {
  /** Ends it right now. */
  stop(): void
  /** true when it is over. */
  readonly done: boolean
}

export interface JuiceOptions {
  /** The same number gives the same random numbers every time. */
  seed?: number
  /** Less shaking and flashing. Default is what people asked their device for. */
  calm?: boolean
  /** The most milliseconds that one update() moves on. Default 100. */
  maxStep?: number
  /** The most shapes at once. Default 600. */
  maxShapes?: number
}

export interface Juice<Where = Place> {
  /** Less shaking and flashing. You can change it at any time. */
  calm: boolean
  /** Starts an effect, for example juice.play(explosion, { x: 100, y: 80 }). */
  play<Played extends Effect<any>>(effect: Played, settings?: Where & SettingsOf<Played>): Run
  /**
   * Call it once per frame with the milliseconds since the last frame.
   * Move your game on by the milliseconds it gives back. That is 0 while an effect freezes the game.
   */
  update(ms: number): number
  /** Ends all effects right now. */
  clear(): void
  /** How many effects are playing. */
  readonly playing: number
  /** How a target looks right now. */
  look(target: unknown): Readonly<Look>
  /** All targets that look different right now. */
  readonly looks: ReadonlyMap<unknown, Readonly<Look>>
  /** How the screen is moved right now. zoom: 1 is normal. */
  readonly camera: { readonly x: number; readonly y: number; readonly angle: number; readonly zoom: number }
  /** The color over the screen right now. */
  readonly flash: { readonly color: string; readonly alpha: number }
  /** Everything there is to draw right now. at is the middle of its effect. */
  readonly shapes: readonly (Readonly<Shape> & { readonly at: Point })[]
}

/** The engine alone. It works everything out but draws nothing. */
export function createJuice<Where = Place>(options?: JuiceOptions, place?: (settings: Where) => { at: Point; to: Point | null }): Juice<Where>

/** Keeps a number between min and max. Without them that is 0 and 1. */
export function clamp(value: number, min?: number, max?: number): number
/** A number on the way from one to the other. u goes from 0 to 1. */
export function lerp(from: number, to: number, u: number): number
/** Turns degrees into radians. */
export function radians(degrees: number): number
/** Calls make this many times and gives back the list. */
export function many<Item>(count: number, make: (i: number) => Item): Item[]
/** Each takes 0 to 1 and gives back 0 to 1, but not at a steady speed. */
export const ease: {
  /** Starts slowly. */
  in(u: number): number
  /** Ends softly. */
  out(u: number): number
  /** Starts slowly and ends softly. */
  inOut(u: number): number
  /** Goes past the end, then settles. */
  back(u: number): number
}
/** Mixes two colors like '#ff8800'. u goes from 0 to 1. */
export function mixColor(from: string, to: string, u: number): string
/** Where a thrown thing is after t milliseconds. Speeds are pixels per second and y points down. */
export function toss(
  t: number,
  thrown: { x?: number; y?: number; vx?: number; vy?: number; gravity?: number; floor?: number; bounce?: number },
): { x: number; y: number; landed: number }
/** Random numbers that can be repeated. The same seed gives the same ones. */
export function createRandom(seed: number): Random`

const CANVAS = `/** The 2D context of your canvas. */
export interface Context2D {
  readonly canvas: { readonly width: number; readonly height: number }
  save(): void
  restore(): void
  getTransform(): { readonly a: number }
  fillRect(x: number, y: number, width: number, height: number): void
}

export interface CanvasOptions extends JuiceOptions {
  /** The color behind the shaking screen, like '#1b1030'. */
  background?: string
  /** The font of numbers that pop up. */
  font?: string
}

export interface CanvasJuice extends Juice {
  /** Wrap your game's drawing: juice.draw(ctx, () => drawGame(ctx)) */
  draw<Context extends Context2D>(ctx: Context, drawGame?: (ctx: Context) => void): void
  /** Draws one target. Inside drawSprite, 0,0 is x,y. Draw with the ctx you are given. */
  sprite<Context extends Context2D>(ctx: Context, target: unknown, x: number, y: number, drawSprite: (ctx: Context) => void): void
}

/** Effects for a game on a 2D canvas. */
export function createCanvasJuice(options?: CanvasOptions): CanvasJuice`

// This does not mention the hints of Three.js itself, because not everyone has them.
const THREE = `/** A mesh, a group or anything else in your Three.js scene. */
export interface Thing3D {
  readonly isObject3D: boolean
}

/** A place in your 3D world, for example enemy.position. */
export interface Point3D {
  x?: number
  y?: number
  z?: number
}

/** Where an effect plays in your 3D world. */
export interface Place3D {
  /** World units, if you give neither at nor target. */
  x?: number
  /** World units, if you give neither at nor target. */
  y?: number
  /** A place or a thing, for example enemy.position. */
  at?: Point3D | Thing3D
  /** Where things fly to, for example your score. */
  to?: Point3D | Thing3D
  /** The thing that is moved, squashed or colored. */
  target?: Thing3D
}

export interface ThreeOptions extends JuiceOptions {
  /** All of Three.js: import * as THREE from 'three' */
  THREE: object
  scene: Thing3D
  camera: Thing3D
  /** How many pixels of an effect are 1 world unit. Default 60. */
  pixelsPerUnit?: number
  /** How far effects are pulled towards the camera, in world units. Default 0.5. */
  lift?: number
  /** The font of numbers that pop up. */
  font?: string
}

export interface ThreeJuice extends Juice<Place3D> {
  /** Wrap your render call: juice.render(() => renderer.render(scene, camera)) */
  render<Result>(draw: () => Result): Result
  /** Takes everything out of the scene again. */
  dispose(): void
}

/** Effects for a Three.js game. */
export function createThreeJuice(options: ThreeOptions): ThreeJuice`

const PAGE = `/** Something on your page, for example a button. null does nothing, so a wrong name doesn't break your page. */
export type PageElement = { getBoundingClientRect(): { readonly left: number; readonly top: number; readonly width: number; readonly height: number } } | null

/** Where an effect plays on your page. */
export interface PagePlace {
  /** Pixels from the left of the window. */
  x?: number
  /** Pixels from the top of the window. */
  y?: number
  /** Something on your page, or a place in the window such as a click event. */
  at?: PageElement | Point
  /** Where things fly to, for example the cart. */
  to?: PageElement | Point
  /** The thing on your page that is moved, squashed or colored. */
  target?: PageElement
}

export interface PageOptions extends JuiceOptions {
  /** The part that moves when the screen shakes. Default is <main>. Don't pick a part with a menu that stays in place. */
  shakes?: PageElement
  /** The font of numbers that pop up. */
  font?: string
}

/** It runs and draws by itself, so you need no loop. */
export type PageJuice = Omit<Juice<PagePlace>, 'update'>

/** Effects for a website. */
export function createPageJuice(options?: PageOptions): PageJuice`

const ADAPTERS = { canvas: CANVAS, three: THREE, page: `${CANVAS}\n\n${PAGE}` }

const isColor = (value) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)

function kindOf(value) {
  if (typeof value !== 'string') return typeof value
  return isColor(value) ? 'string' : 'string | number' // a text may also be a number, like the damage
}

const setting = ([key, param]) => `  /** ${explain(param)} */\n  ${key}?: ${kindOf(param.value)}`

const hint = ({ name, about, params }) =>
  `/** ${about} */\nexport const ${exportName(name)}: Effect<{\n${Object.entries(params).map(setting).join('\n')}\n}>`

export function hintsForEditors({ adapter, effects }) {
  const list = '/** Every effect, in the order of the website. */\nexport const effects: Effect<any>[]'
  return `${[CORE, ADAPTERS[adapter], ...effects.map(hint), list].join('\n\n')}\n`
}
