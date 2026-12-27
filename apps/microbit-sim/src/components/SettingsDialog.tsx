import { AssistantSettings } from "@wendoo/assistant-panel";
import { DocMarkdown } from "@wendoo/docs";
import { Button, Input } from "@wendoo/ui";
import { useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { type AppSettings, DEFAULT_APP_SETTINGS } from "@/services/app-settings";
import { Modal } from "./Modal";

interface SettingsDialogProps {
  onClose: () => void;
}

/**
 * Edits the global app settings. Save and Cancel govern the VS Code Bridge relay URL; what is done in
 * the providers dialog, which the Assistant row opens over them, takes effect at once.
 */
export function SettingsDialog({ onClose }: SettingsDialogProps) {
  const store = useMicrobitSimEnvironment();
  const [draft, setDraft] = useState<AppSettings>(() => store.getAppSettings());

  const save = () => {
    store.updateAppSettings(draft);
    onClose();
  };

  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="space-y-4">
        <AssistantSettings
          assistant={store.assistant}
          renderGuide={(markdown) => <DocMarkdown>{markdown}</DocMarkdown>}
        />
        <div className="space-y-1.5 border-t border-border pt-4">
          <label htmlFor="vscode-bridge-url" className="text-sm font-medium">
            VS Code Bridge URL
          </label>
          <Input
            id="vscode-bridge-url"
            value={draft.vscodeBridgeUrl}
            onChange={(e) => setDraft((prev) => ({ ...prev, vscodeBridgeUrl: e.target.value }))}
            placeholder={DEFAULT_APP_SETTINGS.vscodeBridgeUrl}
          />
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" size="sm" data-testid="settings-save-button" onClick={save}>
          Save
        </Button>
      </div>
    </Modal>
  );
}
