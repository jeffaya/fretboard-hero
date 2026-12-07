function jobsFor(groups) {
  const jobs = new Map();
  for (const {provider, instrument, locale, device} of groups) {
    const app = provider + '/' + instrument;
    if (!jobs.has(app)) jobs.set(app, {provider, instrument, slots: []});
    jobs.get(app).slots.push({locale, device});
  }
  return [...jobs.values()];
}

module.exports = { jobsFor };
