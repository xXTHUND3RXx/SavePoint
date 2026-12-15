import { createHash, timingSafeEqual } from 'node:crypto';
import { NextFunction, Request, RequestHandler, Response } from 'express';

/** Caminhos liberados sem senha (o healthcheck da hospedagem não envia credenciais). */
const OPEN_PATHS = new Set(['/health', '/api/health']);

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/**
 * Protege o app inteiro com uma senha única (HTTP Basic). O navegador mostra
 * o próprio diálogo de login e reenvia as credenciais nas chamadas seguintes,
 * inclusive no retorno do login com a Steam. O nome de usuário é ignorado.
 */
export function requireAccessPassword(password: string): RequestHandler {
  const expected = digest(password);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (OPEN_PATHS.has(req.path)) return next();

    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() === 'basic' && token) {
      // Formato "usuário:senha"; a senha pode conter ":".
      const decoded = Buffer.from(token, 'base64').toString('utf-8');
      const provided = decoded.slice(decoded.indexOf(':') + 1);
      if (timingSafeEqual(digest(provided), expected)) return next();
    }

    res.set('WWW-Authenticate', 'Basic realm="SavePoint", charset="UTF-8"');
    res.status(401).json({ error: { message: 'Senha de acesso necessária.' } });
  };
}
