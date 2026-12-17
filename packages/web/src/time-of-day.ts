import { useEffect, useState, type CSSProperties } from "react";

interface Atmosphere {
  hour: number;
  zenith: string;
  middle: string;
  horizon: string;
  far: string;
  near: string;
  ground: string;
  glow: string;
  stars: number;
  glowX: number;
  glowY: number;
}

const midnight: Atmosphere = {
  hour: 0,
  zenith: "#101328",
  middle: "#282D4D",
  horizon: "#45435F",
  far: "#3D3756",
  near: "#282641",
  ground: "#17182D",
  glow: "#A9BAE7",
  stars: 1,
  glowX: 72,
  glowY: 22,
};

const anchors: readonly Atmosphere[] = [
  midnight,
  {
    hour: 4.5,
    zenith: "#252745",
    middle: "#565071",
    horizon: "#986D82",
    far: "#75566F",
    near: "#49354F",
    ground: "#29243E",
    glow: "#FFBCAC",
    stars: 0.65,
    glowX: 21,
    glowY: 52,
  },
  {
    hour: 6,
    zenith: "#857FA5",
    middle: "#E7A79A",
    horizon: "#FFD4A3",
    far: "#CB8B82",
    near: "#995F68",
    ground: "#684658",
    glow: "#FFE5B4",
    stars: 0.08,
    glowX: 23,
    glowY: 48,
  },
  {
    hour: 8,
    zenith: "#80B7CF",
    middle: "#BBD8D7",
    horizon: "#FFE7BD",
    far: "#EBC394",
    near: "#CE936C",
    ground: "#A9674C",
    glow: "#FFF2CC",
    stars: 0,
    glowX: 30,
    glowY: 32,
  },
  {
    hour: 12,
    zenith: "#65AED1",
    middle: "#A8D7E1",
    horizon: "#FFF0CE",
    far: "#F2D4A8",
    near: "#DDA375",
    ground: "#B97951",
    glow: "#FFFBE2",
    stars: 0,
    glowX: 48,
    glowY: 12,
  },
  {
    hour: 15.5,
    zenith: "#83B9CA",
    middle: "#D9D2B3",
    horizon: "#FFE1A5",
    far: "#EDBD85",
    near: "#CA8659",
    ground: "#A85D3F",
    glow: "#FFF0AC",
    stars: 0,
    glowX: 65,
    glowY: 29,
  },
  {
    hour: 17.5,
    zenith: "#CA8B78",
    middle: "#EDA16F",
    horizon: "#FFD17C",
    far: "#ECA567",
    near: "#B96B46",
    ground: "#824338",
    glow: "#FFE199",
    stars: 0,
    glowX: 77,
    glowY: 45,
  },
  {
    hour: 18.75,
    zenith: "#655C89",
    middle: "#C17789",
    horizon: "#FFAD82",
    far: "#BA7376",
    near: "#7D495E",
    ground: "#472C48",
    glow: "#FFBC90",
    stars: 0.18,
    glowX: 82,
    glowY: 54,
  },
  {
    hour: 20,
    zenith: "#30365E",
    middle: "#66587D",
    horizon: "#A57591",
    far: "#795877",
    near: "#493657",
    ground: "#29223E",
    glow: "#DDAAC4",
    stars: 0.7,
    glowX: 81,
    glowY: 43,
  },
  {
    hour: 22,
    zenith: "#171D39",
    middle: "#353B5E",
    horizon: "#575274",
    far: "#49405F",
    near: "#302B4A",
    ground: "#1D1B35",
    glow: "#B6BAE9",
    stars: 1,
    glowX: 77,
    glowY: 29,
  },
  { ...midnight, hour: 24 },
];

export type SkyStyle = CSSProperties & {
  [key: `--${string}`]: string | number;
};

function interpolate(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixColor(a: string, b: string, t: number): string {
  const channel = (offset: number) =>
    Math.round(
      interpolate(
        Number.parseInt(a.slice(offset, offset + 2), 16),
        Number.parseInt(b.slice(offset, offset + 2), 16),
        t
      )
    );

  return `rgb(${channel(1)} ${channel(3)} ${channel(5)})`;
}

export function getTimeOfDayStyle(date = new Date()): SkyStyle {
  const hour =
    date.getHours() +
    date.getMinutes() / 60 +
    date.getSeconds() / 3600;

  const index = anchors.findIndex((anchor) => anchor.hour > hour);

  const a = anchors[index - 1] ?? midnight;
  const b = anchors[index] ?? anchors[anchors.length - 1];

  const progress = (hour - a.hour) / (b.hour - a.hour);

  // Smoothstep keeps changes gentle around every palette anchor.
  const t = progress * progress * (3 - 2 * progress);

  return {
    "--sky-top": mixColor(a.zenith, b.zenith, t),
    "--sky-middle": mixColor(a.middle, b.middle, t),
    "--sky-horizon": mixColor(a.horizon, b.horizon, t),
    "--dune-far": mixColor(a.far, b.far, t),
    "--dune-near": mixColor(a.near, b.near, t),
    "--dune-ground": mixColor(a.ground, b.ground, t),
    "--sky-glow": mixColor(a.glow, b.glow, t),
    "--stars": interpolate(a.stars, b.stars, t),
    "--glow-x": `${interpolate(a.glowX, b.glowX, t)}%`,
    "--glow-y": `${interpolate(a.glowY, b.glowY, t)}%`,
  };
}

export function useTimeOfDay(): SkyStyle {
  const [style, setStyle] = useState<SkyStyle>(() => getTimeOfDayStyle());

  useEffect(() => {
    const update = () => setStyle(getTimeOfDayStyle());

    const timer = window.setInterval(update, 30_000);

    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("pageshow", update);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("pageshow", update);
    };
  }, []);

  return style;
}
