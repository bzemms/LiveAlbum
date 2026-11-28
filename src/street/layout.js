// Screen layouts the street's CSS switches between, shared with the code that has to agree
// with it (the help toast, and where the camera frames the character next to its panel).

/** Phones: portrait up to 760px wide, or held sideways (little height). Matches style.css. */
export const PHONE_MQ = '(max-width: 760px), (max-height: 500px) and (orientation: landscape)';

/** True where side panels sit at the side (computers, phones held sideways), not at the bottom. */
export const panelAtSide = (w, h) => w > 760 || (h <= 500 && w > h);
