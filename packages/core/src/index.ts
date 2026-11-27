export const GSK_VERSION = '0.1.0';

/** whisper = info, omen = warning, doom = critical */
export type Severity = 'whisper' | 'omen' | 'doom';

export interface HealthResponse {
  status: 'ok';
  app: string;
  db: 'connected' | 'disconnected';
  version: string;
}
