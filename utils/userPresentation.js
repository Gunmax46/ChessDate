const publicUserAttributes = [
  'id',
  'username',
  'displayName',
  'profilePhoto',
  'isProfilePhotoVerified',
  'lastActiveAt',
  'eloRating',
  'country',
  'city',
  'gender',
  'matchPreferences',
  'wins',
  'losses',
  'draws',
];

const settingsService = require('../services/SettingsService');

const FREE_MODE_SUPER_LIKE_BALANCE = 9999;

const REQUIRED_PROFILE_FIELDS = Object.freeze({
  displayName: 'display name',
  gender: 'gender',
  location: 'location',
});

function normalizeMatchPreferences(input) {
  const validOptions = ['male', 'female'];
  const values = Array.isArray(input) ? input : validOptions;
  const normalized = values
    .map((value) => String(value).toLowerCase())
    .filter((value) => validOptions.includes(value));

  return normalized.length > 0 ? Array.from(new Set(normalized)) : validOptions;
}

function getProfileCompletion(user) {
  if (!user) return 0;

  const checklist = [
    user.displayName,
    user.bio,
    user.profilePhoto,
    user.city,
    user.country,
    user.age,
    Array.isArray(user.interests) && user.interests.length > 0,
    user.matchPreferences && user.matchPreferences.length > 0,
  ];

  const completed = checklist.filter(Boolean).length;
  return Math.round((completed / checklist.length) * 100);
}

function hasPlayableDisplayName(user) {
  return Boolean(String(user?.displayName || '').trim());
}

function hasPlayableGender(user) {
  const normalized = String(user?.gender || '')
    .trim()
    .toLowerCase();
  return normalized === 'male' || normalized === 'female';
}

function hasSavedLocation(user) {
  return (
    Number.isFinite(Number(user?.latitude)) &&
    Number.isFinite(Number(user?.longitude))
  );
}

function getMissingRequiredProfileFields(user) {
  const missingFields = [];

  if (!hasPlayableDisplayName(user)) {
    missingFields.push('displayName');
  }

  if (!hasPlayableGender(user)) {
    missingFields.push('gender');
  }

  if (!hasSavedLocation(user)) {
    missingFields.push('location');
  }

  return missingFields;
}

function requiresProfileCompletion(user) {
  return getMissingRequiredProfileFields(user).length > 0;
}

function formatMissingRequiredProfileFields(fields = []) {
  const labels = fields
    .map((field) => REQUIRED_PROFILE_FIELDS[field] || field)
    .filter(Boolean);

  if (labels.length === 0) {
    return 'profile details';
  }

  if (labels.length === 1) {
    return labels[0];
  }

  if (labels.length === 2) {
    return `${labels[0]} and ${labels[1]}`;
  }

  return `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
}

function getRequiredProfileCompletionMessage(user) {
  const missingFields = Array.isArray(user)
    ? user
    : getMissingRequiredProfileFields(user);

  if (missingFields.length === 0) {
    return 'Your profile is ready for play.';
  }

  if (missingFields.length === 1 && missingFields[0] === 'location') {
    return 'Location is required before you can play. Please save your location first.';
  }

  return `Complete your profile before you can play. Missing ${formatMissingRequiredProfileFields(
    missingFields,
  )}.`;
}

function sanitizeUser(user) {
  if (!user) return null;
  const value = typeof user.toJSON === 'function' ? user.toJSON() : { ...user };
  delete value.password;
  delete value.isLocationVisible;
  if (settingsService.isFreeModeEnabled()) {
    value.superLikeBalance = Math.max(
      FREE_MODE_SUPER_LIKE_BALANCE,
      Number(value.superLikeBalance || 0),
    );
  }
  value.matchPreferences = normalizeMatchPreferences(value.matchPreferences);
  value.profileCompletion = getProfileCompletion(value);
  value.hasSavedLocation = hasSavedLocation(value);
  value.missingRequiredProfileFields = getMissingRequiredProfileFields(value);
  value.requiresProfileCompletion = value.missingRequiredProfileFields.length > 0;
  return value;
}

module.exports = {
  publicUserAttributes,
  normalizeMatchPreferences,
  getProfileCompletion,
  hasSavedLocation,
  getMissingRequiredProfileFields,
  requiresProfileCompletion,
  formatMissingRequiredProfileFields,
  getRequiredProfileCompletionMessage,
  sanitizeUser,
};
