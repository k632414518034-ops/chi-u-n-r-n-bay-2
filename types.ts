export interface Participant {
  id: string;
  number: string;
  name: string;
  note?: string;
}

export interface DrawResult {
  id: string;
  round: number;
  participantId: string;
  number: string;
  name: string;
  note?: string;
  drawnAt: string; // ISO timestamp
}

export type DrawPhase = 'IDLE' | 'SCANNING' | 'AWAKENING' | 'ASCENDING' | 'REVEALED';

export interface DrawSettings {
  allowRepeat: boolean;
  soundEnabled: boolean;
}

export interface ParsedImportResult {
  items: Omit<Participant, 'id'>[];
  detectedFormat: string;
  warnings: string[];
}
