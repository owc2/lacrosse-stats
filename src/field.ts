// Dimensions in yards from the supplied men's field reference. Six SVG units
// per yard keep circles and line distances proportional at every viewport size.
export const field = {
  length: 110,
  width: 60,
  scale: 6,
  restraining: [35, 75],
  midfield: 55,
  goals: [15, 95],
  creaseRadius: 3,
  goalWidth: 2,
  wingStart: 45,
  wingEnd: 65,
  wingY: [10, 50],
} as const;
