import type { Delivery } from "@masko/player";
import type { PetName } from "../../browser/types";

export const reactions = {
  click: { label: "Pet me", clip: "happy", duration: 0.8, badge: "♥" },
  newTab: { label: "New tab", clip: "curious", duration: 1.2, badge: "+" },
  download: { label: "Download complete", clip: "celebrate", duration: 1.6, badge: "✓" },
  failure: { label: "Error", clip: "oops", duration: 1.2, badge: "!" },
} as const;
export type Reaction = keyof typeof reactions;

// One-shot actions take precedence over the held loading and sleep inputs.
export function petCanvas(name: PetName): Delivery {
  function loop(id: string, duration: number, input?: string) {
    return {
      id, source: "rest", target: "rest", isLoop: true, duration,
      videos: { webm: `/pets/${name}-${id}.webm` },
      conditions: input ? [{ input, op: "==", value: true }] : [],
    };
  }

  return {
    deliverySchemaVersion: 1,
    playerContract: 1,
    requires: [],
    runtimeGraph: {
      runtimeGraphSchemaVersion: 1,
      initialNode: "rest",
      nodes: [{ id: "rest" }],
      inputs: [...Object.keys(reactions).map(key => "action::" + key), "behavior::working", "sleeping"].map(name => ({
        name, type: "boolean", default: false,
      })),
      edges: [
        loop("idle", 3.6),
        ...Object.entries(reactions).map(([key, action]) =>
          loop(action.clip, action.duration, "action::" + key)),
        loop("working", 1.2, "behavior::working"),
        loop("sleep", 3, "sleeping"),
      ],
    },
  };
}
