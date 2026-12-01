const RECORDS_KEY = 'gamekhelbo_desk_racer_records_v1';

const validTime = (seconds) => (Number.isFinite(seconds) && seconds > 0 ? seconds : null);

/** Best times in seconds. A time is null when missing, damaged, or storage is blocked. */
export function loadRaceRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECORDS_KEY));
    return { lap: validTime(saved?.lap), race: validTime(saved?.race) };
  } catch {
    return { lap: null, race: null };
  }
}

/** Saves a faster 'lap' or 'race' time. Returns true only if it beat an earlier saved time. */
export function saveRaceRecord(type, seconds) {
  const records = loadRaceRecords();
  const previous = records[type];
  if (validTime(seconds) === null || (previous !== null && seconds >= previous)) return false;
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify({ ...records, [type]: seconds }));
  } catch {
    return false;
  }
  return previous !== null;
}
