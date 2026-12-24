// Playback is a round property. Waiting is transient and clears on release.
export const holdPoints = { D: .81, E: .835, F: .86, G: .92 };
export const flashPeaks = { D: .26, E: .82, F: .88, G: .28 };
export const confettiColors = {A:['#54fcff','#f6fdff','#88a8ff'],B:['#ebaa42','#fff4c2','#fece64'],C:['#ff7d77','#ffc34d','#6ebdfe','#f7f8ee'],D:['#ffda4d','#ec3e53','#63dd83','#58d6e4','#fff0c2'],E:['#7ef4ff','#9bb0ff','#ff82c8','#ffffff'],F:['#ffd257','#fff4c2','#e8972c','#ffe596'],G:['#68ffca','#ffd978','#e6fff6','#38e8b0']};

export function leadInMs(theme, duration, semi) {
  return semi ? Math.ceil(duration * Math.round(1000 * (holdPoints[theme] ?? 1)) / 1000) : duration;
}

export function exitMs(theme, semi) {
  return theme === 'classic' ? 0 : holdPoints[theme] ? (semi ? 430 : 350) : 420;
}
