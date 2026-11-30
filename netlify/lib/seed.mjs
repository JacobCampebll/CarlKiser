// Starting content shipped with the site. Anything saved in the editor overrides it.
import settings from "../../content/settings.json" with { type: "json" };
import julyAug2026 from "../../content/editions/2026-07-july-august.json" with { type: "json" };

export const seedSettings = settings;
export const seedEditions = {
  "2026-07-july-august": julyAug2026,
};
