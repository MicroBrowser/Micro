import type { Identity } from "../../browser/profiles";
const colors = ["#596477","#3266ae","#7851aa","#aa406d","#b04e32","#8b651a","#29745b","#137486"];
export function Avatar({profile}:{profile:Identity}) {
  return <span aria-hidden className="profile-avatar" style={{background:colors[profile.color]}}>
    {Array.from(profile.name)[0]?.toLocaleUpperCase()}
  </span>;
}
export {colors};
