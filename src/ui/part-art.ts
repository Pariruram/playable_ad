let serial = 0;

// Layered, shaded icons with the colored paint, polished rims and charcoal wings of the reference.
export function partArt(stage: number, variant: number): string {
  const key = `part${++serial}`;
  const gradient = (id: string, from: string, to: string, x = "0%", y = "100%") =>
    `<linearGradient id="${key + id}" x2="${x}" y2="${y}"><stop stop-color="${from}"></stop><stop offset="1" stop-color="${to}"></stop></linearGradient>`;
  const fill = (id: string) => `url(#${key + id})`;
  const alloy = [
    ["#ecfcff", "#648597"],
    ["#fff2bd", "#98602e"],
    ["#f2f8ff", "#7b879a"],
  ][variant];
  const defs = `<defs>${gradient("paint", "#ffd68d", "#ce4e10")}${gradient("lip", "#556779", "#0a1221")}${gradient("glass", "#f0fdff", "#5a819e")}${gradient("chrome", alloy[0], alloy[1], "70%", "100%")}${gradient("wing", "#7b899d", "#1b2536")}${gradient("deep", "#344659", "#080f1a")}</defs>`;
  let art: string;

  if (stage === 0) {
    const lip = [
      "M13 81Q64 92 115 81L112 88Q62 95 16 88Z",
      "M11 81L4 91L122 91L117 80L107 84H20Z",
      "M9 76L5 87L19 91H109L122 86L117 76L106 83H21Z",
    ][variant];
    art = `<path d="M15 67L8 79l5 10q51 12 102 0l5-10-8-12-3-17Q96 32 66 31 30 29 18 49Z" fill="${fill("paint")}" stroke="#522b22" stroke-width="2.6"></path><path d="M22 50q18-17 43-16 23-1 42 16L98 66l-69 1Z" fill="#ff9840" stroke="#c55a25" stroke-width="1.4"></path><path d="m36 40 9 21m43-21-7 21M59 36l-1 23m13-22 2 22" fill="none" stroke="#ba5a31" stroke-width="1.2" opacity=".85"></path><path d="M21 53q15-3 24 14l-23 2q-9-5-1-16Zm86 0q-15-3-24 14l23 2q9-5 1-16Z" fill="${fill("glass")}" stroke="#152032" stroke-width="2.5"></path><path d="M24 55q8-1 14 8m66-8q-8-1-14 8" fill="none" stroke="#effbff" stroke-width="2" stroke-linecap="round"></path><path d="M41 72h46l9 7-10 8H42l-10-8Z" fill="#142033" stroke="#a84521" stroke-width="2"></path><path d="M42 75h44m-47 4h50m-45 4h40" stroke="#526174" stroke-width="1.1" stroke-dasharray="3 2"></path><path d="M14 75l16-3 4 7-6 6-12-1Zm100 0-16-3-4 7 6 6 12-1Z" fill="#302634"></path><circle cx="23" cy="79" r="3.4" fill="#ffe9bb"></circle><circle cx="105" cy="79" r="3.4" fill="#ffe9bb"></circle><path d="${lip}" fill="${fill("lip")}" stroke="#0a1220" stroke-width="1.6"></path>${variant === 2 ? '<path d="M11 76l3 7m103-7-3 7" stroke="#78d1e3" stroke-width="3"></path>' : ""}`;
  } else if (stage === 1) {
    const spokes = [9, 5, 7][variant];
    const shape = [
      "M59 58Q62 45 66 30L73 30Q68 48 70 59Z",
      "M60 58L56 31Q64 29 72 31L68 58Z",
      "M59 58L59 30H69L69 58Z",
    ][variant];
    art = `<circle cx="64" cy="58" r="40" fill="${fill("deep")}" stroke="#09101b" stroke-width="4"></circle><circle cx="64" cy="58" r="34.5" fill="${fill("chrome")}" stroke="#131c2c" stroke-width="1.9"></circle><circle cx="64" cy="58" r="29" fill="#202837" stroke="#f3f5ff" stroke-opacity=".7" stroke-width="1.3"></circle><circle cx="64" cy="58" r="24" fill="#192332" stroke="#3d4c60" stroke-width="2"></circle>${Array.from(
      { length: spokes },
      (_, index) =>
        `<path d="${shape}" transform="rotate(${(index * 360) / spokes} 64 58)" fill="${fill("chrome")}" stroke="#192334" stroke-width=".82"></path>`,
    ).join(
      "",
    )}<circle cx="64" cy="58" r="11" fill="${fill("chrome")}" stroke="#33404e" stroke-width="1.5"></circle><circle cx="64" cy="58" r="5.1" fill="${fill("deep")}" stroke="#e3f3fc" stroke-width=".9"></circle>${[0, 1, 2, 3, 4].map((index) => `<circle cx="64" cy="50.3" r="1.1" transform="rotate(${index * 72} 64 58)" fill="#f9fbff"></circle>`).join("")}<path d="M35 36a36 36 0 0 1 50-7" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.7" stroke-linecap="round"></path>`;
  } else {
    const single = variant === 0;
    art = `${single ? "" : `<path d="M35 59h12l-2 24 7 6H33l-2-4 7-13Zm58 0H81l2 24-7 6h19l2-4-7-13Z" fill="${fill("wing")}" stroke="#090f19" stroke-width="2.4"></path>`}${variant === 2 ? `<path d="M23 69l81-1 4 8q-45-3-87 0Z" fill="${fill("wing")}" stroke="#101725" stroke-width="2"></path>` : ""}<path d="${single ? "M12 62l14-16q40 11 76 0l14 16-8 11q-44-3-88 0Z" : "M12 55l8-14 6 6q35-6 76 0l6-6 8 14-1 9-14-7q-37-4-74 0l-14 7Z"}" fill="${fill("wing")}" stroke="#101723" stroke-width="2.7"></path><path d="${single ? "M23 56q42 7 83 0" : "M18 52l5-7 5 5q38-5 71 0l6-5 5 7"}" stroke="#d2dbe6" stroke-width="2" stroke-opacity=".75" fill="none" stroke-linecap="round"></path><path d="M28 59q38-4 72 0" fill="none" stroke="#0f1924" stroke-width="2"></path>`;
  }
  return `<svg viewBox="0 12 128 96" aria-hidden="true">${defs}${art}</svg>`;
}
