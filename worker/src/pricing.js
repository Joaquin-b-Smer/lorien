export function calculateCelebrationQuote({
  minGuests = 6,
  maxGuests = 30,
  defaultGuests = 12,
  eventTypes = [],
  durations = [],
  experiences = [],
  addons = [],
  eventTypeId,
  guestsCount,
  durationId,
  durationHours,
  experienceId,
  addonIds = [],
}) {
  const eventType =
    eventTypes.find((e) => e.id === eventTypeId || String(e.dbId) === String(eventTypeId)) ||
    eventTypes[0] || {
      id: 'privado',
      label: 'Celebración Privada',
      tagline: '',
      basePerPersonArs: 35000,
    };

  const duration =
    durations.find((d) => String(d.id) === String(durationId)) ||
    durations.find((d) => Number(d.hours) === Number(durationHours)) ||
    durations[0] || {
      id: 0,
      name: '2 hs 30 min',
      hours: 2.5,
      shortDescription: 'Experiencia Esencial',
      label: '2 hs 30 min · Experiencia Esencial',
      priceAdjustmentArs: 0,
    };

  const experience =
    experiences.find(
      (ex) => String(ex.id) === String(experienceId) || String(ex.dbId) === String(experienceId)
    ) ||
    experiences[0] || {
      id: 'modelado-libre',
      label: 'Modelado manual libre',
      description: '',
      included: true,
      extraPerPersonArs: 0,
    };

  const safeMin = Math.max(1, Number(minGuests) || 6);
  const safeMax = Math.max(safeMin, Number(maxGuests) || 30);
  const guests = Math.min(
    safeMax,
    Math.max(safeMin, Math.round(Number(guestsCount) || Number(defaultGuests) || safeMin))
  );

  let groupDiscountRate = 0;
  if (guests >= 20) groupDiscountRate = 0.1;
  else if (guests >= 14) groupDiscountRate = 0.05;

  const durationAdj = Math.max(0, Number(duration.priceAdjustmentArs) || 0);
  const experienceExtra = experience.included
    ? 0
    : Math.max(0, Number(experience.extraPerPersonArs) || 0);
  const basePerPerson = Math.round(eventType.basePerPersonArs + durationAdj + experienceExtra);
  const baseSubtotal = basePerPerson * guests;
  const groupDiscountArs = Math.round(baseSubtotal * groupDiscountRate);

  const normalizedAddonIds = new Set((Array.isArray(addonIds) ? addonIds : []).map(String));
  const selectedAddons = addons.filter(
    (a) => normalizedAddonIds.has(String(a.id)) || normalizedAddonIds.has(String(a.dbId))
  );

  const addonsBreakdown = selectedAddons.map((addon) => ({
    id: addon.id,
    label: addon.label,
    totalArs: addon.type === 'per_person' ? addon.priceArs * guests : addon.priceArs,
  }));

  const addonsTotalArs = addonsBreakdown.reduce((sum, item) => sum + item.totalArs, 0);
  const estimatedTotalArs = baseSubtotal - groupDiscountArs + addonsTotalArs;
  const pricePerPersonArs = Math.round(estimatedTotalArs / guests);

  return {
    eventType,
    duration,
    experience,
    guests,
    baseSubtotal,
    groupDiscountRate,
    groupDiscountArs,
    addonsBreakdown,
    addonsTotalArs,
    estimatedTotalArs,
    pricePerPersonArs,
  };
}
