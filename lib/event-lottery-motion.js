// Playback is a round property. Waiting is transient and clears on release.
export const holdPoints = { D: .81, E: .835, F: .86, G: .92, H: .855, I: .94, J: .73, M: .63 };
export const flashPeaks = { D: .26, E: .82, F: .88, G: .28, H: .72, I: 0, J: 0, M: 0 };
export const confettiColors = {A:['#54fcff','#f6fdff','#88a8ff'],B:['#ebaa42','#fff4c2','#fece64'],C:['#ff7d77','#ffc34d','#6ebdfe','#f7f8ee'],D:['#ffda4d','#ec3e53','#63dd83','#58d6e4','#fff0c2'],E:['#7ef4ff','#9bb0ff','#ff82c8','#ffffff'],F:['#ffd257','#fff4c2','#e8972c','#ffe596'],G:['#68ffca','#ffd978','#e6fff6','#38e8b0'],H:['#FFD466','#5CEBFF','#D9383A','#FFF5C4','#2B4C8C'],
  I:['#ffe872','#ff6355','#75f1fa'], J:['#ebfbff','#7ce7fa','#ffdd98'], M:['#ffd87a','#fff0af','#ec392e']};

export function leadInMs(theme, duration, semi) {
  duration = Math.max(duration, {H:4400, I:5400, J:5200, M:4800}[theme] ?? 0);
  return semi ? Math.ceil(duration * Math.round(1000 * (holdPoints[theme] ?? 1)) / 1000) : duration;
}

export function exitMs(theme, semi) {
  if (theme === 'H') return semi ? 440 : 360;
  if (theme === 'I') return 560;
  if (theme === 'J') return semi ? 1360 : 1120;
  if (theme === 'M') return semi ? 1040 : 880;
  return theme === 'classic' ? 0 : holdPoints[theme] ? (semi ? 430 : 350) : 420;
}
