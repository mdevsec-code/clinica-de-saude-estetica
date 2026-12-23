// Trava da Ana: todo horário citado na resposta precisa ter vindo da agenda
// nesta mesma resposta (senão pode estar ocupado ou bloqueado).

// Horários consultados agora, por dia: 'AAAA-MM-DD' -> 'HH:MM'.
export type CheckedTimes = Map<string, Set<string>>;

// "13:30", "13h30", "13h", "9 horas". Abaixo de 6h com "h" é duração ("1h30").
const TIME_RE = /(?<![\d:/,.])([01]?\d|2[0-3])(?::([0-5]\d)|\s?h(?:oras?|s)?\s?([0-5]\d)?)(?![\d:\p{L}])/giu;
const RANGE_RE = /(\d{2}:\d{2})\s*(?:às|as|até|ate|a|-|–)\s*(?:às |as )?(\d{2}:\d{2})/gi;
const DAY_RE = /(\d{1,2})\/(\d{1,2})|\bdia (\d{1,2})\b|depois de amanhã|amanhã|\bhoje\b|domingo|segunda|terça|quarta|quinta|sexta|sábado/gi;
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// O dia citado no texto é este dia da agenda?
function isDay(m: RegExpMatchArray, iso: string, today: string) {
  if (m[1]) return +m[1] === +iso.slice(8) && +m[2] === +iso.slice(5, 7);
  if (m[3]) return +m[3] === +iso.slice(8);
  const word = m[0].toLowerCase();
  if (word === 'hoje') return iso === today;
  if (word === 'amanhã') return iso === addDays(today, 1);
  if (word === 'depois de amanhã') return iso === addDays(today, 2);
  return WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()] === word;
}

// Devolve os horários do texto que a agenda não confirmou nesta resposta.
// openingTimes: aberturas e fechamentos da clínica ("das 09:00 às 18:00" pode).
export function unverifiedTimes(reply: string, checked: CheckedTimes, openingTimes: string[], today: string) {
  const text = reply
    .normalize('NFC')
    .replace(TIME_RE, (all, h: string, min?: string, hMin?: string) =>
      min === undefined && +h < 6 ? all : `${h.padStart(2, '0')}:${min ?? hMin ?? '00'}`,
    )
    .replace(RANGE_RE, (all, from: string, to: string) => (openingTimes.includes(from) && openingTimes.includes(to) ? '' : all));

  const days = [...text.matchAll(DAY_RE)];
  const bad = [...text.matchAll(/\d{2}:\d{2}/g)].filter((time) => {
    // O dia de um horário é o último citado antes dele ou, se não houver, o primeiro depois.
    const day = days.filter((d) => d.index! < time.index!).pop() ?? days[0];
    return ![...checked].some(([iso, times]) => times.has(time[0]) && (!day || isDay(day, iso, today)));
  });
  return [...new Set(bad.map((m) => m[0]))];
}
