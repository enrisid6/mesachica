const zone = 'America/Argentina/Buenos_Aires';
const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit',
  hourCycle:'h23', hour:'2-digit', minute:'2-digit'
});
const label = new Intl.DateTimeFormat('es-AR', {
  timeZone:zone, weekday:'short', day:'numeric', month:'short', year:'numeric',
  hourCycle:'h23', hour:'2-digit', minute:'2-digit'
});

// Inputs represent the newsroom's wall clock, regardless of the browser's timezone.
export function argentinaTime(value) {
  const p = Object.fromEntries(clock.formatToParts(new Date(value)).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
}
export const scheduleLabel = value => label.format(new Date(value))+' (Argentina)';

export function publicationTime(local, now=Date.now()) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) throw Error('Completá la fecha y la hora.');
  const wall = Date.parse(local+':00Z');
  if (!Number.isFinite(wall)) throw Error('Revisá la fecha y la hora.');
  const offset = Date.parse(argentinaTime(wall)+':00Z')-wall;
  const instant = wall-offset;
  if (argentinaTime(instant)!==local) throw Error('Revisá la fecha y la hora.');
  if (instant<=now) throw Error('Elegí una fecha y hora futuras en Argentina.');
  return new Date(instant).toISOString();
}
