import type { ComponentPropsWithoutRef } from "react";
import "./Toggle.css";

type Props = Omit<ComponentPropsWithoutRef<"input">,"type"|"role"|"className">;

export default function Toggle(props:Props) {
  return <input {...props} type="checkbox" role="switch" className="setting-toggle"/>;
}
