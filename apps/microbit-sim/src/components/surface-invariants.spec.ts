import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

function componentSource(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

/** Every index `pattern` matches in `source`. */
function indexesOf(source: string, pattern: RegExp): number[] {
  return [...source.matchAll(new RegExp(pattern, "g"))].map((match) => match.index ?? -1);
}

/**
 * Identifiers of brain-diagnostic DETAILS. Device surfaces may reflect a brain's
 * error STATUS -- a plain boolean such as `store.brainHasErrors(id)`, which names
 * none of these -- but must not reach into the diagnostic details these
 * identifiers expose. The toast path likewise carries no diagnostics. So none of
 * these may appear in those components.
 */
const BRAIN_DIAGNOSTIC_IDENTIFIERS = [
  /flashState\.errors/,
  /flash\.errors/,
  /FlashDiagnostic/,
  /typecheckResult/i,
  /BrainDiagnosticEntry/,
  /newProblems/,
  /resolvedProblems/,
];

const DEVICE_COMPONENTS = ["InstanceCard.tsx", "MicrobitDevice.tsx", "Simulator.tsx"];

describe("device surfaces consume no brain-diagnostic state", () => {
  for (const component of DEVICE_COMPONENTS) {
    test(`${component} references no brain-diagnostic identifier`, () => {
      const source = componentSource(component);
      for (const identifier of BRAIN_DIAGNOSTIC_IDENTIFIERS) {
        assert.doesNotMatch(source, identifier);
      }
    });
  }
});

/**
 * Diagnostic-payload accesses of the install report. The toast path presents
 * through the shared presenter, whose payloads carry no diagnostics, so the
 * component never reads the report's problem lists.
 */
const REPORT_DIAGNOSTIC_ACCESSES = [
  /outcome\.newProblems/,
  /outcome\.resolvedProblems/,
  /typecheckResult/i,
  /BrainDiagnosticEntry/,
  /FlashDiagnostic/,
];

describe("the extension toast path consumes no brain-diagnostic state", () => {
  test("ProjectHeader.tsx references no diagnostic payload of the install report", () => {
    const source = componentSource("ProjectHeader.tsx");
    for (const identifier of REPORT_DIAGNOSTIC_ACCESSES) {
      assert.doesNotMatch(source, identifier);
    }
  });
});

describe("the header menu gates Settings, not About, on chrome.showSettings", () => {
  test("the menu trigger renders unconditionally and only the Settings item is gated", () => {
    const source = componentSource("ProjectHeader.tsx");

    const gateMatches = [...source.matchAll(/chrome\.showSettings/g)];
    assert.strictEqual(gateMatches.length, 1, "expected exactly one chrome.showSettings reference");
    const gateIndex = gateMatches[0].index;
    assert.ok(gateIndex !== undefined);

    const triggerIndex = source.indexOf('data-testid="app-menu-button"');
    assert.ok(triggerIndex >= 0, 'expected a hamburger trigger with data-testid="app-menu-button"');
    assert.ok(triggerIndex < gateIndex, "the menu trigger must render before (outside) the showSettings gate");

    const gateCloseIndex = source.indexOf(")}", gateIndex);
    assert.ok(gateCloseIndex >= 0, "expected a closing )} for the showSettings conditional");

    const settingsButtonIndex = source.indexOf('data-testid="settings-button"');
    assert.ok(settingsButtonIndex >= 0, "expected a settings-button menu item");
    assert.ok(
      settingsButtonIndex > gateIndex && settingsButtonIndex < gateCloseIndex,
      "settings-button must render inside the showSettings gate"
    );

    const aboutButtonIndex = source.indexOf('data-testid="about-button"');
    assert.ok(aboutButtonIndex >= 0, "expected an about-button menu item");
    assert.ok(aboutButtonIndex > gateCloseIndex, "about-button must render outside (after) the showSettings gate");
  });
});

describe("the header menu exposes a Learn more submenu with external links", () => {
  test("the app-menu-button trigger is present and the submenu carries both link targets", () => {
    const source = componentSource("ProjectHeader.tsx");

    assert.ok(
      source.includes('data-testid="app-menu-button"'),
      'expected the hamburger trigger to carry data-testid="app-menu-button"'
    );

    assert.ok(source.includes('data-testid="homepage-link"'), "expected a homepage-link menu item");
    assert.ok(source.includes('data-testid="github-link"'), "expected a github-link menu item");

    assert.ok(source.includes('href="https://wendoo-lang.org"'), "expected the homepage link's exact href");
    assert.ok(
      source.includes('href="https://github.com/wendoo-lang/wendoo-lang"'),
      "expected the github link's exact href"
    );
  });
});

/**
 * `panel/panel-standing.spec.ts` of `@wendoo/assistant-panel` pins what each change does to the panel and
 * to the count of the person's own opens. These pin where BrainEditor.tsx makes each change, which decides
 * whose doing it is.
 */
describe("the assistant region opens and takes the keyboard only when it should", () => {
  const source = componentSource("BrainEditor.tsx");
  const body = source.slice(source.indexOf("export function BrainEditor("));

  /** Asserts that the editor's body names `change` once, between `start` and the next `end`. */
  function assertOnlyWithin(change: string, start: string, end: string): void {
    const uses = indexesOf(body, new RegExp(`\\b${change}\\b`));
    const from = body.indexOf(start);
    const to = body.indexOf(end, from);
    assert.ok(from >= 0 && to >= 0, `BrainEditor.tsx holds ${start}`);
    assert.equal(uses.length, 1, `${change} is used in one place`);
    assert.ok(uses[0]! > from && uses[0]! < to, `${change} stands within ${start}`);
  }

  test("only where the person opens and closes the region counts as their doing", () => {
    assertOnlyWithin("panelSetByPerson", "const setAssistantOpen = useCallback(", "[brainKey]");
  });

  test("whether a provider is in use is read as the editor opens, and not again", () => {
    assertOnlyWithin("panelAtEditorOpening", "useState(() =>", ");\n  const isAssistantOpen");
  });

  test("the count of the person's opens reaches the assistant's panel", () => {
    assert.match(body, /opensByPerson=\{assistantOpensByPerson\}/);
    assert.match(componentSource("AssistantSidePanel.tsx"), /opensByPerson=\{opensByPerson\}/);
  });

  test("the count of the opens made by touch reaches the assistant's panel", () => {
    assert.match(body, /opensByTouch=\{assistantOpensByTouch\}/);
    assert.match(componentSource("AssistantSidePanel.tsx"), /opensByTouch=\{opensByTouch\}/);
  });
});

describe("the brain editor and the brains of the store", () => {
  const source = componentSource("BrainEditor.tsx");

  test("BrainEditor.tsx opens a brain in the one editing state the store keeps of it", () => {
    assert.equal(indexesOf(source, /store\.brainEdits\.open\(brainId\)/).length, 1);
    assert.match(source, /editingState=\{editingState\}/);
    assert.doesNotMatch(source, /srcBrainDef|new BrainEditingState/);
  });

  test("closing it, however it is closed, stops the assistant and then hands over what waits", () => {
    assert.match(source, /return \(\) => \{\s*assistant\.stopAll\(\);\s*store\.brainEdits\.close\(\);\s*\};/);
  });

  test("it cannot undo a brain's creation, nor drop its edits", () => {
    assert.doesNotMatch(source, /removeBrain|forget/);
  });
});

describe("the brain the assistant panel draws and navigates against", () => {
  const panelSource = componentSource("AssistantSidePanel.tsx");

  test("AssistantSidePanel.tsx builds the places from the brain the editor stands", () => {
    assert.match(panelSource, /brainPlacesOf\(edited, workspaces\)/);
  });

  test("AssistantSidePanel.tsx hands those places to the assistant's panel", () => {
    assert.match(panelSource, /brainPlaces=\{brainPlaces\}/);
  });
});
