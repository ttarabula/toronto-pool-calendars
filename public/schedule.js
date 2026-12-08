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
  // Leaves the SSR fallback (program count) alone if the baked-in days don't
  // reach today, rather than wrongly claiming there are no swims.
  const glance = (schedule, status) => {
    const todayBlock = schedule.querySelector(`.day[data-date="${today}"]`);
    if (!todayBlock) return;
    const li = [...schedule.querySelectorAll('li[data-end]')]
      .find(li => li.dataset.end > now);
    if (!li) {
      status.textContent = todayBlock.querySelector('li') ? 'No more swims today' : 'No swims today';
      return;
    }
    const title = li.lastChild.textContent.trim();
    const date = li.dataset.start.slice(0, 10);
    const day = date === today ? 'Next' : date === tomorrow ? 'Tomorrow'
      : li.closest('.day').querySelector('h3').textContent;
    status.classList.toggle('live', li.dataset.start <= now);
    status.textContent = li.dataset.start <= now
      ? `Now: ${title} until ${clock(li.dataset.end.slice(11))}`
      : `${day}: ${title} ${clock(li.dataset.start.slice(11))}`;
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
