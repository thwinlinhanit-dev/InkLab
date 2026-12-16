import type { LabId } from "../curriculum/schema.ts";
import { LAB_MANIFESTS, getLabManifest } from "./manifests.ts";

export interface LabStateSnapshot {
  labId: string;
  summaryText: string;
  structuredState: Record<string, unknown>;
  lastUserAction?: string;
  error?: string | null;
}

export interface LabController {
  executeCommand(action: string, payload: Record<string, unknown>): void;
  getSnapshot(): LabStateSnapshot;
  checkCondition(expectedCondition: string): boolean;
}

export interface LabMetadata {
  id: LabId;
  name: string;
  tagline: string;
  supportedActions: string[];
}

/** Derived compatibility view of the single-source lab manifests. */
export const LAB_METADATA: Record<LabId, LabMetadata> = Object.fromEntries(
  LAB_MANIFESTS.map((manifest) => [
    manifest.id,
    {
      id: manifest.id,
      name: manifest.name,
      tagline: manifest.tagline,
      supportedActions: [...manifest.supportedActions],
    },
  ]),
) as Record<LabId, LabMetadata>;

export const ALL_LAB_IDS: LabId[] = LAB_MANIFESTS.map((manifest) => manifest.id);

export function labShortLabel(labId: LabId): string {
  return getLabManifest(labId).shortLabel;
}
