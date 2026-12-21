import type { Identity } from "../../browser/profiles";
import { ToolIcon } from "./ToolIcon";
import type { AvatarChoice } from "../../browser/profiles";

const iconPaths = {
  person: "",
  briefcase: "M3 7h18v13H3zM8 7V4h8v3M3 12h18M10 12v2h4v-2",
  book: "M12 6v14M3 4h5l4 2 4-2h5v14h-5l-4 2-4-2H3z",
  globe: "M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0zM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18",
  leaf: "M5 19c0-9 5-14 15-15 0 10-5 15-13 15M4 20l10-10",
  star: "m12 3 2.8 5.7 6.3.9-4.5 4.5 1 6.2-5.6-3-5.6 3 1-6.2-4.5-4.5 6.3-.9z",
};

export function AvatarIcon({name}: {name:Extract<AvatarChoice,{kind:"icon"}>["name"]}){
  if(name==="person") return <ToolIcon name="profile"/>;
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={iconPaths[name]}/>
  </svg>;
}

const colors = ["#596477","#3266ae","#7851aa","#aa406d","#b04e32","#8b651a","#29745b","#137486"];
export function Avatar({profile}:{profile:Identity}) {
  return <span aria-hidden className="profile-avatar" style={{background:colors[profile.color]}}>
    {profile.avatar?.kind==="photo" ? <img src={profile.avatar.image} alt="" className="size-full rounded-full object-cover" /> :
      profile.avatar?.kind==="icon" ? <AvatarIcon name={profile.avatar.name}/> : Array.from(profile.name)[0]?.toLocaleUpperCase()}
  </span>;
}
export {colors};
