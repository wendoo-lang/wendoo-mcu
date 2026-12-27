import { trialsCommand } from "@wendoo/assistant-trials";
import { resultsDir } from "./results-dir";
import { microbitTrials } from "./trials";

trialsCommand(process.argv.slice(2), microbitTrials, resultsDir);
