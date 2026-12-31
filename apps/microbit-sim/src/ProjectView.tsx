import type { RefObject } from "react";
import { BrainList } from "./components/BrainList";
import { BridgePanel } from "./components/BridgePanel";
import { ProjectHeader } from "./components/ProjectHeader";
import { Simulator } from "./components/Simulator";
import { useMicrobitSimEnvironment } from "./contexts/microbit-sim-environment";
import type { ProjectActions } from "./hooks/use-project-actions";

interface ProjectViewProps {
  projectActions: ProjectActions;
  /** Set to the element that takes the keyboard when the app comes to this view. */
  arrivalRef: RefObject<HTMLHeadingElement | null>;
}

/** The open project: its header, its brains and its simulated micro:bits. */
export function ProjectView({ projectActions, arrivalRef }: ProjectViewProps) {
  const { chrome } = useMicrobitSimEnvironment();
  return (
    <div className="min-h-screen">
      <ProjectHeader projectActions={projectActions} arrivalRef={arrivalRef} />
      <main className="p-4 sm:p-6">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-8 lg:grid-cols-2">
          {/* On a single column the wrapper dissolves (display: contents), making all three
              sections grid items so the bridge panel can order below the simulator. */}
          <div className="contents lg:block lg:space-y-8">
            <BrainList />
            {chrome.showBridgePanel && (
              <div className="order-last">
                <BridgePanel />
              </div>
            )}
          </div>
          <Simulator />
        </div>
      </main>
    </div>
  );
}
