// Temporada de Natal: de 1º de dezembro a 6 de janeiro (Dia de Reis), com o
// interruptor de Painel → Site ("season.natal"). ?natal=1 / ?natal=0 na URL
// força ligado/desligado — para ver o visual fora de época ou desligá-lo.
export function isChristmasSeason(date = new Date()): boolean {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
}

export function christmasEnabled(toggle: string, date = new Date()): boolean {
  const forced = new URLSearchParams(window.location.search).get('natal');
  if (forced === '1') return true;
  if (forced === '0') return false;
  return toggle !== 'não' && isChristmasSeason(date);
}

// Os tokens de tokens.css trocam por :root[data-season='natal'].
export function applySeason(enabled: boolean) {
  if (enabled) document.documentElement.dataset.season = 'natal';
  else delete document.documentElement.dataset.season;
}

// Dias até a véspera (24/12); depois dela, 0.
export function daysUntilChristmasEve(date = new Date()): number {
  const eve = new Date(date.getFullYear(), 11, 24);
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(0, Math.round((eve.getTime() - today.getTime()) / 86_400_000));
}
