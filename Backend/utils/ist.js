/**
 * The nursery works on Indian time, so "today" and every date filter mean an
 * Indian calendar day, wherever the server and the database happen to run.
 */
const IST = 'Asia/Kolkata';
const istDateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' });

/** YYYY-MM-DD in India for a moment in time. */
function istDate(date = new Date()) {
  return istDateFormat.format(date);
}

/** The instant an Indian calendar day begins. */
function istDayStart(day) {
  return new Date(`${day}T00:00:00+05:30`);
}

module.exports = { IST, istDate, istDayStart };
