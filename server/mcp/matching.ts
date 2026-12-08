import { calculateMatchScore } from '../../src/lib/match-score.js';

export function calculateMcpMatch(profile: Record<string, unknown>, property: Record<string, unknown>) {
  return calculateMatchScore({ perfil_interesse: profile }, property);
}
