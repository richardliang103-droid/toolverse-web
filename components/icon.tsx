const paths = {
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5",
  star: "M12 2.75 14.94 8.7l6.56.95-4.75 4.63 1.12 6.53L12 17.73l-5.87 3.08 1.12-6.53L2.5 9.65l6.56-.95Z",
  folder: "M2.5 6a2 2 0 0 1 2-2H10l2.5 3H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4.5a2 2 0 0 1-2-2ZM3 10.5h18",
  moon: "M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  grid: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z",
  list: "M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11",
  chart: "M3 20h18M5 16v-5m7 5V4m7 12V8",
  image: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 4 4 5-6 4 5M10.5 8A1.5 1.5 0 1 1 7.5 8a1.5 1.5 0 0 1 3 0Z",
  text: "M4 8V4h16v4M12 4v16m-4 0h8",
  random: "M3 6h2c6 0 8 12 14 12h2l-3-3m3 3-3 3M3 18h2c2 0 3.5-1.4 5-3.2M14 9.2C15.5 7.4 17 6 19 6h2l-3-3m3 3-3 3",
  utility: "M13.5 3.5a6 6 0 0 0-3 7L3 18a2.2 2.2 0 0 0 3 3l7.5-7.5a6 6 0 0 0 7.3-7.3L17 10l-3-3 3.8-3.8a6 6 0 0 0-4.3.3Z",
  clip: "m20 11-8.7 8.7a5.5 5.5 0 0 1-7.8-7.8l9-9a3.8 3.8 0 0 1 5.4 5.4l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.4-8.4",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  open: "M5 19 19 5M6 5h13v13",
  close: "m6 6 12 12M6 18 18 6",
};

export function Icon({ name, size = 20, filled = false }: {
  name: keyof typeof paths;
  size?: number;
  filled?: boolean;
}) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
