import test from "node:test";
import assert from "node:assert/strict";
import { blocks, stylesByName, blockShortcut } from "../src/shell/components/noteBlocks.ts";

test("every Windows shortcut in the slash menu selects the advertised block", () => {
  assert.deepEqual(blocks, ["Title", "Heading", "Subheading", "Text", "Checklist", "Bulleted List",
    "Numbered List", "Quote", "Code Block", "Divider"]);
  for (const name of blocks) {
    const hint = stylesByName[name][1];
    if (name === "Divider") continue;
    const key = hint.split("+").at(-1);
    const keyboard = {
      ctrlKey: true, shiftKey: hint.includes("Shift"), altKey: hint.includes("Alt"),
      code: /\d/.test(key) ? "Digit" + key : "Key" + key, key: key.toLowerCase(),
    };
    assert.equal(blockShortcut(keyboard), name);
    assert.equal(blockShortcut({ ...keyboard, ctrlKey: false }), undefined);
  }
  assert.equal(blockShortcut({ ctrlKey: true, shiftKey: true, altKey: false, code: "Digit8", key: "*" }), "Bulleted List");
});
