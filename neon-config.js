/*
 * Endereços do Neon (cardápio editável e pedidos ficam lá). Não é senha: podem ficar públicos,
 * quem protege os dados é o login + as regras do banco (banco/nadoces.sql).
 * Onde achar, no console do Neon (projeto nadoces, branch production):
 *   - dataApi: Data API → "API URL" (termina em /rest/v1)
 *   - auth:    igual ao dataApi, trocando "apirest" por "neonauth" e "/rest/v1" por "/auth"
 *
 * Com null, o site usa o cardápio de dados.js e os pedidos vão pelo WhatsApp.
 * "teste" (opcional): endereços de uma branch de teste, usados só em localhost com ?teste.
 *
 * Exemplo:
 * const NEON_CONFIG = {
 *   dataApi: 'https://ep-xxxx.apirest.c-2.us-east-2.aws.neon.tech/neondb/rest/v1',
 *   auth: 'https://ep-xxxx.neonauth.c-2.us-east-2.aws.neon.tech/neondb/auth',
 *   teste: { dataApi: '...', auth: '...' },
 * };
 */
const NEON_CONFIG = {
  dataApi: 'https://ep-holy-thunder-be015cf1.apirest.c-9.us-east-2.aws.neon.tech/neondb/rest/v1',
  auth: 'https://ep-holy-thunder-be015cf1.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth',
};
