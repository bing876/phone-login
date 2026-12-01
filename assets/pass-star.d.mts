/** Type declarations for the extracted 3D mascot engine (pass-star.mjs). */

export interface MountAvatarOptions {
  /** Body shape id, e.g. "star" | "ghost" | "cat" | "droplet". */
  body?: string;
  color?: string;
  eyeColor?: string;
  /** Render size in CSS pixels; also sets the host element's inline size. */
  size?: number;
  /** Animation state, e.g. "idle" | "thinking" | "working". */
  state?: string;
  /** Renderer fill ratio (0-1). */
  fill?: number;
  maxFrameRate?: number;
  isPlaying?: boolean;
  /** Whether the avatar's eyes follow the pointer. */
  followPointer?: boolean;
  seed?: string;
}

export interface MountedAvatar {
  setState(next: string): void;
  setShape(shape: string): void;
  setColor(color: string, eyeColor?: string): void;
  followPointer(enabled: boolean): void;
  blink(): void;
  look(direction: "left" | "right" | "up" | "down" | "center"): void;
  pause(): void;
  play(): void;
  destroy(): void;
}

/** Mounts an animated 3D mascot into `host` (which receives an appended canvas) and returns a handle. */
export function mountAvatar(host: HTMLElement, options?: MountAvatarOptions): MountedAvatar;

export const characters: { id: string; name: string }[];
export function exportOBJ(id: string): string;
