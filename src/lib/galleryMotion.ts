export const SMALL_GALLERY = '(max-width: 819px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px)';
export const OUTER_RADIUS = 18;
export const INNER_RADIUS = 12.2;
export const WALL_HEIGHT = 6.2;
export const EXHIBIT_Y = 1.95;
export const EXHIBIT_WIDTH = 1.36;
export const EXHIBIT_HEIGHT = EXHIBIT_WIDTH * 763 / 567;
const FULL_TURN = Math.PI * 2;
const STEP = FULL_TURN / 36;
const FOCUS_SECONDS = 0.95;
const ENTRANCE_SECONDS = 1.4;
const FOLLOW_TIME = 0.36;
const SETTLED = 0.00005;

export type ExhibitPosition = { angle: number; outer: boolean; index: number };
export type CameraPose = { th: number; r: number; yaw: number; y: number; pitch: number };
type Transition = { from: CameraPose; to: CameraPose; elapsed: number; entrance: boolean };

export const exhibitPositions: ExhibitPosition[] = [
  ...Array.from({ length: 36 }, (_, slot) => ({ angle: slot * STEP, outer: true, index: slot % 9 })),
  ...Array.from({ length: 24 }, (_, slot) => ({
    angle: (slot + 0.5) * FULL_TURN / 24,
    outer: false,
    index: (slot + 4) % 9,
  })),
];

export function poseVectors({ th, r, yaw, y, pitch }: CameraPose) {
  const cosine = Math.cos(th);
  const sine = Math.sin(th);
  const x = r * cosine;
  const z = r * sine;
  return {
    x, y, z,
    lookX: x + Math.cos(yaw) * sine + Math.sin(yaw) * cosine,
    lookY: y + pitch,
    lookZ: z - Math.cos(yaw) * cosine + Math.sin(yaw) * sine,
  };
}

const lerp = (start: number, end: number, t: number) => start + (end - start) * t;

export class GalleryMotion {
  private portrait: boolean;
  private reduced: boolean;
  private target: number;
  private transition: Transition | null = null;
  focused: ExhibitPosition | null = null;
  pose: CameraPose;

  constructor(portrait: boolean, reduced: boolean) {
    this.portrait = portrait;
    this.reduced = reduced;
    this.target = this.offset;
    this.pose = this.walkPose();
    if (!reduced) this.pose = { ...this.pose, th: this.pose.th + 0.16, r: this.pose.r - 0.35 };
  }

  private get offset() {
    return this.portrait ? 0.14 + 0.9 * STEP : 0.14;
  }

  private walkPose(): CameraPose {
    return this.portrait
      ? { th: this.target, r: 15.4, yaw: -0.42, y: 1.90, pitch: -0.10 }
      : { th: this.target, r: 15.6, yaw: -0.30, y: 1.92, pitch: -0.12 };
  }

  private focusPose(exhibit: ExhibitPosition): CameraPose {
    const difference = exhibit.angle - this.pose.th;
    const distance = this.portrait ? 5.2 : 4.26;
    return {
      th: this.pose.th + Math.atan2(Math.sin(difference), Math.cos(difference)),
      r: exhibit.outer ? OUTER_RADIUS - distance : INNER_RADIUS + distance,
      yaw: exhibit.outer ? Math.PI / 2 : -Math.PI / 2,
      y: EXHIBIT_Y - (this.portrait ? 1.05 : 0.52),
      pitch: 0,
    };
  }

  private glide(to: CameraPose, entrance = false) {
    if (this.reduced) {
      this.pose = to;
      this.transition = null;
    } else {
      this.transition = { from: this.pose, to, elapsed: 0, entrance };
    }
  }

  enter() {
    this.glide(this.walkPose(), true);
  }

  configure(portrait: boolean, reduced: boolean) {
    if (portrait === this.portrait && reduced === this.reduced) return;
    const priorOffset = this.offset;
    this.portrait = portrait;
    this.reduced = reduced;
    this.target += this.offset - priorOffset;
    this.glide(this.focused ? this.focusPose(this.focused) : this.walkPose());
  }

  get walkTarget() {
    return this.target;
  }

  walkTo(angle: number) {
    this.target = angle;
    if (this.transition?.entrance) this.transition = null;
    if (this.reduced) this.pose = this.walkPose();
  }

  step(direction: 1 | -1) {
    this.walkTo((Math.round((this.target - this.offset) / STEP) - direction) * STEP + this.offset);
  }

  focus(exhibit: ExhibitPosition) {
    this.focused = exhibit;
    this.glide(this.focusPose(exhibit));
  }

  stepBack() {
    if (!this.focused) return;
    this.focused = null;
    this.target = this.pose.th + this.offset;
    this.glide(this.walkPose());
  }

  get moving() {
    return this.transition !== null || (!this.focused && this.pose.th !== this.target);
  }

  tick(dt: number) {
    const transition = this.transition;
    if (transition) {
      const { from, to, entrance } = transition;
      transition.elapsed += dt;
      const t = Math.min(1, transition.elapsed / (entrance ? ENTRANCE_SECONDS : FOCUS_SECONDS));
      if (t === 1) {
        this.pose = to;
        this.transition = null;
        return;
      }
      const cubic = entrance ? 1 - 2 ** (-10 * t) : 1 - (1 - t) ** 3;
      this.pose = {
        th: lerp(from.th, to.th, entrance ? cubic : 1 - (1 - t) ** 4),
        r: lerp(from.r, to.r, cubic),
        yaw: lerp(from.yaw, to.yaw, entrance ? cubic : 1 - (1 - t) ** 2),
        y: lerp(from.y, to.y, cubic),
        pitch: lerp(from.pitch, to.pitch, cubic),
      };
    } else if (!this.focused) {
      const delta = this.target - this.pose.th;
      const th = Math.abs(delta) < SETTLED ? this.target : this.pose.th + delta * (1 - Math.exp(-dt / FOLLOW_TIME));
      this.pose = { ...this.walkPose(), th };
    }
  }
}
