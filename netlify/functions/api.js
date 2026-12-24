import { handleApiRequest } from "../../server/api.js";

/**
 * Dünner Netlify-Functions-Adapter:
 * Leitet alle /api/*-Anfragen an das gemeinsame Backend in server/api.js weiter.
 * Dadurch läuft exakt dieselbe Business-Logik auf Netlify UND auf deinem 24/7-Server.
 */
export async function handler(event) {
  const queryString = event.rawQuery || new URLSearchParams(event.queryStringParameters || {}).toString();
  const result = await handleApiRequest({
    method: event.httpMethod,
    rawPath: event.path || "",
    queryString,
    headers: event.headers || {},
    rawBody: event.body || "",
  });

  return {
    statusCode: result.statusCode,
    headers: result.headers,
    body: result.body,
  };
}
