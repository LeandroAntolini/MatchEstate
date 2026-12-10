import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { JWTVerifyGetKey } from 'jose';
import type { McpConfig } from './config.ts';

type IncomingHttpHeaders = { authorization?: string };

export class McpAccessError extends Error {
  constructor(public status: 401 | 403, public code: 'invalid_token' | 'insufficient_scope' | 'connection_required') {
    super(code);
  }
}

export interface McpIdentity {
  issuer: string;
  subject: string;
  clientId: string;
  scopes: string[];
}

export function createIdentityVerifier(config: McpConfig, key: JWTVerifyGetKey = createRemoteJWKSet(new URL(config.jwksUrl))) {
  return async (headers: IncomingHttpHeaders): Promise<McpIdentity> => {
    const authorization = headers.authorization;
    if (!authorization || !/^Bearer [^\s]+$/i.test(authorization)) throw new McpAccessError(401, 'invalid_token');
    let claims;
    try {
      const verified = await jwtVerify(authorization.slice(7), key, {
        issuer: config.issuer,
        audience: config.resource,
        algorithms: ['RS256', 'ES256'],
        requiredClaims: ['sub', 'exp', 'iat'],
        clockTolerance: 5,
      });
      claims = verified.payload;
    } catch {
      throw new McpAccessError(401, 'invalid_token');
    }
    const clientId = claims.azp ?? claims.client_id;
    if (typeof clientId !== 'string' || !config.clientIds.includes(clientId) ||
        (claims.azp && claims.client_id && claims.azp !== claims.client_id)) {
      throw new McpAccessError(401, 'invalid_token');
    }
    const scopes = typeof claims.scope === 'string' ? claims.scope.split(' ').filter(Boolean) : [];
    if (!scopes.includes('crm:read')) throw new McpAccessError(403, 'insufficient_scope');
    if (!claims.sub) throw new McpAccessError(401, 'invalid_token');
    return { issuer: config.issuer, subject: claims.sub, clientId, scopes };
  };
}

