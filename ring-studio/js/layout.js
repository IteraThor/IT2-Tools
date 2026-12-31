// Small facts about the camera arms that the designs need too.

// an arm points straight up or down: small things of a design go from 2, 4, 8 and 10 o'clock to right beside the arms
export const beside = (layout, h) => (/^3-(bottom|top)/.test(layout) ? { 2: 1, 4: 5, 8: 7, 10: 11 }[h] ?? h : h);
