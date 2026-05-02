const GLOBAL_DISTANCE_SENTINELS = new Set(['global', 'any', 'all']);
const MAX_MATCH_DISTANCE_KM = 10000;

function normalizePreferredMatchDistance(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  if (
    typeof value === 'string' &&
    GLOBAL_DISTANCE_SENTINELS.has(value.trim().toLowerCase())
  ) {
    return null;
  }

  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  if (numeric <= 0) return null;

  return Math.min(MAX_MATCH_DISTANCE_KM, Math.round(numeric));
}

module.exports = {
  MAX_MATCH_DISTANCE_KM,
  normalizePreferredMatchDistance,
};
