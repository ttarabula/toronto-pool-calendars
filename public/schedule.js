// Schedules are baked in at build time (once a day), so trim them to the
// viewer's actual "now" in Toronto: drop past days, dim finished sessions,
// and relabel today/tomorrow. data-days on a .schedule caps how many days show.
// On the index, each pool's collapsed summary also gets a now/next line.
(() => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date()).reduce((o, p) => (o[p.type] = p.value, o), {});
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const now = `${today}T${parts.hour}:${parts.minute}`;
  const tomorrowDate = new Date(`${today}T12:00:00Z`);
  tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
  const tomorrow = tomorrowDate.toISOString().slice(0, 10);

  const clock = hhmm => {
    const [h, m] = hhmm.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  };
  const glance = (schedule, status) => {
    const upcoming = [...schedule.querySelectorAll('li[data-end]')]
      .filter(li => li.dataset.end > now);
    const li = upcoming[0];
    const title = li && li.lastChild.textContent.trim();
    status.classList.toggle('live', !!li && li.dataset.start <= now);
    if (!li) status.textContent = 'No swims today';
    else if (li.dataset.start <= now) status.textContent = `Now: ${title} until ${clock(li.dataset.end.slice(11))}`;
    else if (li.dataset.start.startsWith(today)) status.textContent = `Next: ${title} ${clock(li.dataset.start.slice(11))}`;
    else status.textContent = `Tomorrow: ${title} ${clock(li.dataset.start.slice(11))}`;
  };

  for (const schedule of document.querySelectorAll('.schedule')) {
    const status = schedule.closest('details')?.querySelector('summary .status');
    if (status) glance(schedule, status);
    const limit = Number(schedule.dataset.days) || Infinity;
    const days = [...schedule.querySelectorAll('.day')];
    let shown = 0;
    for (const day of days) {
      const date = day.dataset.date;
      if (date < today || shown >= limit) { day.remove(); continue; }
      shown++;
      const h3 = day.querySelector('h3');
      if (date === today) h3.textContent = 'Today';
      else if (date === tomorrow) h3.textContent = 'Tomorrow';
      for (const li of day.querySelectorAll('li[data-end]')) {
        if (li.dataset.end <= now) li.classList.add('past');
      }
    }
    if (days.length && !shown) schedule.remove();
  }
})();
