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

const DEVICE_COMPONENTS = ["InstanceCard.tsx", "Simulator.tsx", "project/LiveBoard.tsx", "project/MicrobitColumn.tsx"];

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
  test("LibrariesDialog.tsx references no diagnostic payload of the install report", () => {
    const source = componentSource("project/LibrariesDialog.tsx");
    for (const identifier of REPORT_DIAGNOSTIC_ACCESSES) {
      assert.doesNotMatch(source, identifier);
    }
  });
});

describe("the project menu", () => {
  const source = componentSource("project/ProjectMenu.tsx");

  /** The JSX that stands only where `flag` of the app's chrome is true. */
  function gatedBy(flag: string): string {
    const start = source.indexOf(`{chrome.${flag} && (`);
    assert.ok(start >= 0, `expected an entry gated by chrome.${flag}`);
    return source.slice(start, source.indexOf("\n          )}", start));
  }

  test("leaves out what the app's mode has no use for, and nothing else", () => {
    const gated = {
      showProjectFiles: ["import-project-item", "export-project-item"],
      showBridge: ["bridge-item"],
      showSettings: ["settings-item"],
    };
    for (const [flag, items] of Object.entries(gated)) {
      const found = [...gatedBy(flag).matchAll(/testId="([^"]+)"/g)].map((match) => match[1]);
      assert.deepEqual(found, items);
    }
  });

  test("keeps the libraries, the import of a brain, About and the links in every mode", () => {
    const gated = ["showProjectFiles", "showBridge", "showSettings"].map(gatedBy).join("");
    for (const item of ["libraries-item", "import-brain-item", "about-item", "homepage-link", "github-link"]) {
      assert.ok(source.includes(`testId="${item}"`), `expected ${item}`);
      assert.ok(!gated.includes(`testId="${item}"`), `${item} stands in every mode`);
    }
    assert.ok(source.includes('href="https://wendoo-lang.org"'));
    assert.ok(source.includes('href="https://github.com/wendoo-lang/wendoo-lang"'));
  });

  test("withholds the import of a brain where the project's record could not be read", () => {
    const entry = source.slice(source.indexOf('testId="import-brain-item"'));
    assert.match(entry.slice(0, entry.indexOf("/>")), /isDisabled=\{store\.host\.projectRecordFailure !== undefined\}/);
  });
});

describe("the view of one micro:bit", () => {
  const source = componentSource("project/OneMicrobit.tsx");
  const editor = source.slice(source.indexOf("<BrainEditor\n"));
  const editorProps = editor.slice(0, editor.indexOf("/>"));

  test("stands the editor only once it has the area for it", () => {
    assert.match(source, /\{area && \(\s*<BrainEditor\s/);
    assert.match(editorProps, /area=\{area\}/);
  });

  test("keeps the editor and the assistant's panel for another micro:bit of the same brain", () => {
    assert.match(editorProps, /brainId=\{instance\.brainId\}/);
    assert.doesNotMatch(source, /\bkey=/);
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
