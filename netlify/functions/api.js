import { handleApiRequest } from "../../server/api.js";

/**
 * Dünner Netlify-Functions-Adapter:
 * Leitet alle /api/*-Anfragen an das gemeinsame Backend in server/api.js weiter.
 * Dadurch läuft exakt dieselbe Business-Logik auf Netlify UND auf deinem 24/7-Server.
 */
export async function handler(event, context) {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }

  try {
    const queryString = event.rawQuery || new URLSearchParams(event.queryStringParameters || {}).toString();
    const rawBody = event.body
      ? event.isBase64Encoded
        ? Buffer.from(event.body, "base64").toString("utf8")
        : event.body
      : "";

    const result = await handleApiRequest({
      method: event.httpMethod,
      rawPath: event.path || "",
      queryString,
      headers: event.headers || {},
      rawBody,
    });

    return {
      statusCode: result.statusCode,
      headers: result.headers,
      body: result.body,
    };
  } catch (error) {
    console.error("[Netlify API Handler Fatal]", error);
    return {
      statusCode: 500,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
      body: JSON.stringify({
        error: "Serverfehler in der API-Funktion. Bitte prüfe die Netlify Function Logs.",
      }),
    };
  }
}
