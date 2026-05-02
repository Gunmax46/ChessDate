function canExposeLocation(target) {
  if (!target) return false;
  return target.isLocationVisible !== false;
}

function buildApproximateLocationForViewer(viewer, target, {
  entitlementService,
  locationService,
}) {
  const features = entitlementService.getFeatureSet(viewer);
  if (!features.canViewApproxLocation || !canExposeLocation(target)) {
    return null;
  }

  return locationService.getApproximateLocation(target, 2);
}

function buildDistanceForViewer(viewer, target, {
  entitlementService,
  locationService,
}) {
  if (!canExposeLocation(target) || !entitlementService.hasRequiredLocation(viewer)) {
    return null;
  }

  const distance = locationService.getDistance(
    viewer.latitude,
    viewer.longitude,
    target.latitude,
    target.longitude
  );

  return Number.isFinite(distance) ? Math.round(distance * 10) / 10 : null;
}

module.exports = {
  buildApproximateLocationForViewer,
  buildDistanceForViewer,
  canExposeLocation,
};
