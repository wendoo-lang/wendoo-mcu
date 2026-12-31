import { buildActiveProjectExportDocument, type ImportAppChunkResult, type ProjectManager } from "@wendoo/app-host";
import { type BoardColor, isBoardColor } from "@/components/microbit-board/board-colors";
import { name as appName } from "../../package.json";

/** App name microbit-sim's session chunk is keyed under in a `.wendoo` document's manifest `app` map. */
export const MICROBIT_SIM_APP_CHUNK_KEY = appName;

/** Project app-data key holding the brain list: a {@link MicrobitSimAppChunk} as JSON. */
export const BRAIN_LIST_KEY = "brain-list";

/** A micro:bit as a project stores it. */
export interface StoredMicrobit {
  readonly id: string;
  /** Absent until the project has been opened once. */
  readonly color?: BoardColor;
}

/** A brain's entry in the brain list: its id, and the micro:bits that run it, in order. */
export interface ListedBrain<Microbit extends StoredMicrobit = StoredMicrobit> {
  readonly id: string;
  readonly microbits: readonly Microbit[];
}

/**
 * What microbit-sim stores of a project beside the brains themselves, alike in
 * its app data, in a document manifest's `app` map and in a folder's
 * `wendoo.json`: the brains in order, each with its micro:bits.
 */
export interface MicrobitSimAppChunk {
  readonly brains: readonly ListedBrain[];
}

function entriesWithId(value: unknown): { id: string; [key: string]: unknown }[] {
  return Array.isArray(value) ? value.filter((entry) => typeof entry?.id === "string") : [];
}

/** Reads microbit-sim's session chunk from a shared document, tolerating absence and malformed shapes. */
export function parseMicrobitSimAppChunk(appChunk: unknown): MicrobitSimAppChunk {
  const { brains } = (appChunk ?? {}) as { brains?: unknown };
  return {
    brains: entriesWithId(brains).map(({ id, microbits }) => ({
      id,
      microbits: entriesWithId(microbits).map(({ id, color }) => (isBoardColor(color) ? { id, color } : { id })),
    })),
  };
}

/** Reads the app-data record stored under {@link BRAIN_LIST_KEY}. An absent or malformed one lists no brains. */
export function parseBrainList(raw: string | undefined): MicrobitSimAppChunk {
  try {
    return parseMicrobitSimAppChunk(JSON.parse(raw ?? "null"));
  } catch {
    return { brains: [] };
  }
}

/** Translates microbit-sim's imported session chunk into seeded app-data. */
export function translateMicrobitSimAppChunk(appChunk: unknown): ImportAppChunkResult & {
  appData: Record<string, string>;
} {
  const app = parseMicrobitSimAppChunk(appChunk);
  return { diagnostics: [], appData: app.brains.length > 0 ? { [BRAIN_LIST_KEY]: JSON.stringify(app) } : {} };
}

/**
 * Builds a shared `.wendoo` document string for the active project: the
 * common export document with microbit-sim's session chunk embedded in the
 * manifest's `app` map. Chunks stored for other apps are preserved.
 */
export async function buildMicrobitSimExportDocument(
  projectManager: ProjectManager,
  payload: MicrobitSimAppChunk
): Promise<string> {
  const doc = await buildActiveProjectExportDocument(projectManager, {
    appChunk: { name: MICROBIT_SIM_APP_CHUNK_KEY, chunk: payload },
  });
  return JSON.stringify(doc, null, 2);
}
