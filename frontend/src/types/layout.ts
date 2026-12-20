export type ScenarioId =
  | '1D Motion'
  | '2D Projectile'
  | 'River-Boat'
  | 'Rain-Man';

export type InputTab = 'text' | 'photo';

export interface LayoutParamField {
  key: string;
  label: string;
  unit?: string;
  placeholder: string;
}

export interface LayoutReadoutItem {
  label: string;
  placeholderValue: string;
}

export interface HistoryEntry {
  id: string;
  scenario: ScenarioId;
  summary: string;
  timestamp: string;
}