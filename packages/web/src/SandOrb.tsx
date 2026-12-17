import { useEffect, useRef } from "react";

export type SandState =
  | "idle"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking";

interface SandOrbProps {
  state: SandState;
  volume: number;
  slow?: boolean;
}

const SIZE = 320;
const CENTER = SIZE / 2;
const RADIUS = 101;
const COUNT = 2400;

const COLORS = [
  "#653724",
  "#995027",
  "#B9682C",
  "#C77B34",
  "#DE9740",
  "#EFB458",
  "#F9CA71",
  "#FFDB88",
  "#FFE5A0",
  "#FFF1BD",
];

function seededRandom(seed: number) {
  let n = seed >>> 0;

  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function grainColor(x: number, y: number, noise: number) {
  const nx = x / RADIUS;
  const ny = y / RADIUS;

  const z = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));

  const light = -0.44 * nx - 0.62 * ny + 0.65 * z;

  const index = Math.round(
    clamp(3.5 + light * 4.2 + noise * 2.2, 0, COLORS.length - 1)
  );

  return COLORS[index];
}

function makeCore() {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * 2;
  canvas.height = SIZE * 2;

  const ctx = canvas.getContext("2d");

  if (!ctx) return canvas;

  ctx.scale(2, 2);
  ctx.translate(CENTER, CENTER);

  const random = seededRandom(1847);

  const gradient = ctx.createRadialGradient(
    -35,
    -43,
    5,
    -12,
    -16,
    RADIUS * 1.14
  );

  gradient.addColorStop(0, "#FFE3A0");
  gradient.addColorStop(0.35, "#F4BF66");
  gradient.addColorStop(0.66, "#D78C39");
  gradient.addColorStop(0.87, "#B1662D");
  gradient.addColorStop(1, "#784028");

  ctx.fillStyle = gradient;

  ctx.beginPath();
  ctx.arc(0, 0, RADIUS * 0.958, 0, Math.PI * 2);
  ctx.fill();

  // A permanent granular underlayer prevents a hollow particle cloud.
  for (let i = 0; i < 18000; i++) {
    const theta = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * RADIUS * 0.97;

    const x = Math.cos(theta) * r;
    const y = Math.sin(theta) * r;
    const size = 0.38 + random() * 1.15;

    ctx.fillStyle = grainColor(x, y, random() - 0.5);
    ctx.globalAlpha = 0.42 + random() * 0.5;

    ctx.fillRect(x, y, size, size * (0.65 + random() * 0.45));
  }

  ctx.globalAlpha = 1;

  return canvas;
}

export function SandOrb({
  state,
  volume,
  slow = false,
}: SandOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const input = useRef({
    state,
    volume,
    slow,
  });

  useEffect(() => {
    input.current = {
      state,
      volume: clamp(volume, 0, 1),
      slow,
    };
  }, [state, volume, slow]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", {
      alpha: true,
    });

    if (!ctx) return;

    const core = makeCore();
    const random = seededRandom(63421);

    const angle = new Float32Array(COUNT);
    const radius = new Float32Array(COUNT);
    const size = new Float32Array(COUNT);
    const phase = new Float32Array(COUNT);

    const dx = new Float32Array(COUNT);
    const dy = new Float32Array(COUNT);
    const vx = new Float32Array(COUNT);
    const vy = new Float32Array(COUNT);

    const noise = new Float32Array(COUNT);

    for (let i = 0; i < COUNT; i++) {
      angle[i] = random() * Math.PI * 2;

      // Extra grains at the silhouette make the edge feel loose.
      radius[i] =
        i < COUNT * 0.38
          ? RADIUS * (0.94 + random() * 0.075)
          : Math.sqrt(random()) * RADIUS;

      size[i] = 0.65 + random() * 1.15;
      phase[i] = random() * Math.PI * 2;
      noise[i] = random() - 0.5;
    }

    let scale = 1;

    const resize = () => {
      const width = canvas.getBoundingClientRect().width;

      if (width <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixels = Math.max(1, Math.round(width * dpr));

      if (canvas.width !== pixels || canvas.height !== pixels) {
        canvas.width = pixels;
        canvas.height = pixels;
      }

      scale = pixels / SIZE;
    };

    const motion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    let frame = 0;
    let last = 0;
    let time = 0;
    let amplitude = 0;
    let swirl = 0;
    let rotation = 0;
    let speech = 0;
    let beat = 0;

    const draw = (now: number) => {
      if (document.hidden) return;

      const reduced = motion.matches;

      const dt = reduced
        ? 0
        : Math.min(1 / 30, Math.max(0, (now - last) / 1000));

      last = now;
      time += dt;

      const current = input.current;

      const listening = current.state === "listening";

      const thinking =
        current.state === "thinking" ||
        current.state === "transcribing";

      const speaking = current.state === "speaking";

      const targetAmplitude = listening
        ? Math.sqrt(current.volume)
        : 0;

      const response =
        targetAmplitude > amplitude ? 22 : 7;

      amplitude +=
        (targetAmplitude - amplitude) *
        (1 - Math.exp(-response * dt));

      const targetSwirl = thinking
        ? current.state === "thinking"
          ? 1
          : 0.62
        : 0;

      swirl +=
        (targetSwirl - swirl) *
        (1 - Math.exp(-3.2 * dt));

      speech +=
        ((speaking ? 1 : 0) - speech) *
        (1 - Math.exp(-12 * dt));

      rotation += dt * swirl * 0.78;
      beat += dt * (current.slow ? 0.75 : 1);

      const breathing = reduced
        ? 1
        : 1 + Math.sin((time * Math.PI * 2) / 5.8) * 0.012;

      const bodyScale =
        breathing + amplitude * 0.033 + speech * 0.006;

      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, SIZE, SIZE);

      ctx.save();
      ctx.translate(CENTER, CENTER);

      ctx.scale(bodyScale, bodyScale);

      ctx.drawImage(
        core,
        -CENTER,
        -CENTER,
        SIZE,
        SIZE
      );

      ctx.restore();

      ctx.save();
      ctx.translate(CENTER, CENTER);

      let previousColor = "";

      for (let i = 0; i < COUNT; i++) {
        const r = radius[i];
        const depth = r / RADIUS;

        const theta =
          angle[i] +
          rotation * (1.12 - depth * 0.85);

        const ripple =
          amplitude *
          (2.8 * Math.sin(theta * 5 - time * 5.4) +
            1.7 * Math.sin(theta * 8 + time * 3.6));

        const eddy =
          swirl *
          Math.sin(depth * 14 - time * 2.2 + phase[i] * 0.15) *
          2.2 *
          (1 - Math.min(depth, 1));

        const distance =
          r * bodyScale +
          ripple * depth * depth +
          eddy;

        const homeX = Math.cos(theta) * distance;
        const homeY = Math.sin(theta) * distance;

        if (!reduced && dt > 0) {
          const pulse =
            0.5 +
            0.5 *
              Math.sin(
                beat * 15 +
                  homeX * 0.075 +
                  Math.sin(beat * 6.1) * 1.7
              );

          const surface =
            depth > 0.85 && homeY < 35 ? 1 : 0;

          const settled =
            Math.abs(dy[i]) < 0.6 &&
            Math.abs(vy[i]) < 9;

          // Moving clusters detach together during speech.
          if (
            speaking &&
            settled &&
            random() <
              dt *
                speech *
                (0.32 + surface * 4.7) *
                pulse *
                pulse
          ) {
            vy[i] =
              -(55 + random() * 93 + surface * 45) *
              (0.65 + pulse * 0.35);

            vx[i] =
              (random() - 0.5) * 62 +
              (homeX / RADIUS) * 22;
          }

          // Horizontal spring with damping.
          vx[i] += (-36 * dx[i] - 5.8 * vx[i]) * dt;
          dx[i] += vx[i] * dt;

          // Gravity acts until the grain reaches its home surface.
          if (dy[i] < 0 || vy[i] < 0) {
            vy[i] += 525 * dt;
            dy[i] += vy[i] * dt;

            if (dy[i] >= 0) {
              dy[i] = 0;

              vy[i] =
                vy[i] > 28 ? -vy[i] * 0.2 : 0;
            }
          }

          if (
            Math.abs(dx[i]) < 0.015 &&
            Math.abs(vx[i]) < 0.1
          ) {
            dx[i] = 0;
            vx[i] = 0;
          }
        }

        const drift = reduced
          ? 0
          : Math.sin(time * 1.15 + phase[i]) *
            (0.22 + amplitude * 0.52);

        const x = homeX + (reduced ? 0 : dx[i]) + drift;
        const y = homeY + (reduced ? 0 : dy[i]);

        const airborne = !reduced && dy[i] < -3;

        const color = airborne
          ? COLORS[6 + (i % 4)]
          : grainColor(homeX, homeY, noise[i]);

        if (color !== previousColor) {
          ctx.fillStyle = color;
          previousColor = color;
        }

        const s = size[i];

        ctx.fillRect(
          x - s * 0.5,
          y - s * 0.5,
          s,
          s * 0.86
        );
      }

      ctx.restore();

      if (!reduced) {
        frame = requestAnimationFrame(draw);
      }
    };

    const restart = () => {
      cancelAnimationFrame(frame);

      if (document.hidden) return;

      resize();
      last = performance.now();

      frame = requestAnimationFrame(draw);
    };

    const observer = new ResizeObserver(restart);

    observer.observe(canvas);

    document.addEventListener("visibilitychange", restart);
    motion.addEventListener("change", restart);

    restart();

    return () => {
      cancelAnimationFrame(frame);

      observer.disconnect();

      document.removeEventListener("visibilitychange", restart);
      motion.removeEventListener("change", restart);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="sand-canvas"
      aria-hidden="true"
    />
  );
}
