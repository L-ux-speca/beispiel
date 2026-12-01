// Cloudflare Worker: gift-bot
// Принимает записки, добавленные файлы и статистику сайта.
// Отправляет сообщения в Telegram и сохраняет статистику в Cloudflare KV.
//
// Cloudflare Variables and Secrets:
// BOT_TOKEN   — Secret
// CHAT_ID     — Secret
// SITE_KEY    — Secret
// ADMIN_KEY   — Secret
// ALLOWED_ORIGIN — обычная переменная, например:
// https://example.pages.dev
//
// KV binding:
// Variable name: STATS
// KV namespace: GIFT_STATS

const TITLES = {
  note: "Записка",
  log: "Отчёт о сессии",
  upload: "Добавленный файл"
};

const MAX_TEXT = 30000;
const MAX_DATA = 20000;
const MAX_BODY = 60000;

const MAX_ROWS = 500;
const MAX_SCAN = 10000;

const STORAGE_TTL = 60 * 60 * 24 * 90;


function json(data, status, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}


function getCors(request, env) {
  const origin = request.headers.get("Origin") || "";

  const allowed = (env.ALLOWED_ORIGIN || "")
    .split(",")
    .map(value => value.trim().replace(/\/$/, ""))
    .filter(Boolean);

  if (origin && (!allowed.length || !allowed.includes(origin))) {
    return {
      allowed: false,
      headers: {}
    };
  }

  const headers = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Key, X-Admin, X-Firebase-Token",
    "Access-Control-Max-Age": "86400"
  };

  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return {
    allowed: true,
    headers
  };
}


// Проверяем Firebase ID token на стороне Worker через официальный Identity Toolkit.
// Email берём только из ответа Firebase, а не из данных, присланных браузером.
// Проверяет не только наличие API key, но и принимает ли его Firebase.
// Случайный заведомо неверный токен не создаёт пользователя и не меняет данные:
// Firebase должен ответить INVALID_ID_TOKEN. Ошибки API key означают invalid.
async function checkFirebaseApiKey(env) {
  if (!env.FIREBASE_API_KEY) return "missing";

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: "health-check-invalid-token" }),
        signal: AbortSignal.timeout(6000)
      }
    );

    let payload = {};
    try { payload = await response.json(); } catch { /* non-JSON response */ }
    const message = String(payload?.error?.message || "").toUpperCase();

    if (message.includes("INVALID_ID_TOKEN")) {
      return "valid";
    }
    if (message.includes("API_KEY_INVALID") || message.includes("API_KEY_HTTP_REFERRER_BLOCKED") ||
        message.includes("API_KEY_SERVICE_BLOCKED") || message.includes("PROJECT_NOT_FOUND")) {
      return "invalid";
    }

    // Any other response is inconclusive (e.g. transient Firebase outage).
    return "unreachable";
  } catch (error) {
    console.error("Firebase health check:", error.message || error);
    return "unreachable";
  }
}


async function verifyFirebaseUser(env, request) {
  const token = request.headers.get("X-Firebase-Token") || "";
  if (!token || !env.FIREBASE_API_KEY) {
    throw new Error(!token ? "firebase_token_missing" : "firebase_api_key_missing");
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token })
    }
  );

  if (!response.ok) throw new Error("firebase_token_invalid");
  const result = await response.json();
  const user = Array.isArray(result.users) ? result.users[0] : null;

  if (!user || user.emailVerified !== true || !user.email || !user.localId) {
    throw new Error("firebase_email_not_verified");
  }

  const googleProvider = Array.isArray(user.providerUserInfo)
    && user.providerUserInfo.some(item => item.providerId === "google.com");
  if (!googleProvider) throw new Error("google_provider_required");

  return { uid: user.localId, email: user.email };
}


async function makeHash(value) {
  const data = new TextEncoder().encode(value);

  const digest = await crypto.subtle.digest(
    "SHA-256",
    data
  );

  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
}


async function sendTelegram(env, kind, text) {
  if (!env.BOT_TOKEN || !env.CHAT_ID) {
    throw new Error("telegram_not_configured");
  }

  // Разбиваем длинные сообщения на части.
  const chars = Array.from(text);
  const chunks = [];

  for (let i = 0; i < chars.length; i += 3500) {
    chunks.push(chars.slice(i, i + 3500).join(""));
  }

  for (let i = 0; i < chunks.length; i++) {
    const suffix = chunks.length > 1
      ? ` (${i + 1}/${chunks.length})`
      : "";

    const response = await fetch(
      `https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          chat_id: env.CHAT_ID,
          text: `${TITLES[kind]}${suffix}:\n\n${chunks[i]}`
        })
      }
    );

    let result;

    try {
      result = await response.json();
    } catch {
      throw new Error("telegram_invalid_response");
    }

    if (!response.ok || !result.ok) {
      console.error(
        "Telegram error:",
        response.status,
        result.description || "unknown"
      );

      throw new Error("telegram_failed");
    }
  }

  return chunks.length;
}


async function saveStatistics(env, data, text, user) {
  if (!env.STATS) {
    throw new Error("kv_not_configured");
  }

  const serialized = JSON.stringify(data);

  if (new TextEncoder().encode(serialized).length > MAX_DATA) {
    throw new Error("data_too_large");
  }

  const timestamp = Date.now();

  // Хеш позволяет не создавать новую запись KV,
  // если браузер повторно отправит тот же отчёт.
  const hash = await makeHash(
    JSON.stringify({ text, data })
  );

  const key =
    `log:${String(timestamp).padStart(13, "0")}:${hash}`;

  const record = {
    ...data,
    email: user.email,
    uid: user.uid,
    t: timestamp
  };

  await env.STATS.put(
    key,
    JSON.stringify(record),
    {
      expirationTtl: STORAGE_TTL
    }
  );

  return true;
}


async function getStatistics(env, headers) {
  if (!env.STATS || !env.ADMIN_KEY) {
    return json(
      { error: "kv_or_admin_key_missing" },
      503,
      headers
    );
  }

  const keys = [];
  let cursor;

  do {
    const page = await env.STATS.list({
      prefix: "log:",
      limit: 1000,
      cursor
    });

    keys.push(...page.keys.map(item => item.name));

    cursor = page.list_complete
      ? undefined
      : page.cursor;

  } while (cursor && keys.length < MAX_SCAN);

  // Ключи содержат timestamp, поэтому сортировка
  // позволяет получить последние записи.
  const selected = keys
    .sort()
    .slice(-MAX_ROWS);

  const rows = await Promise.all(
    selected.map(key => env.STATS.get(key, "json"))
  );

  const result = rows
    .filter(Boolean)
    .sort((a, b) => (b.t || 0) - (a.t || 0));

  return json(result, 200, headers);
}


export default {
  async fetch(request, env) {
    const cors = getCors(request, env);

    if (!cors.allowed) {
      return json(
        { error: "origin_not_allowed" },
        403
      );
    }

    const headers = cors.headers;

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers
      });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Проверка состояния Worker.
      if (request.method === "GET" && path === "/health") {
        const firebaseAuthStatus = await checkFirebaseApiKey(env);
        return json({
          ok: true,
          telegram: Boolean(env.BOT_TOKEN && env.CHAT_ID),
          siteKey: Boolean(env.SITE_KEY),
          kv: Boolean(env.STATS),
          adminKey: Boolean(env.ADMIN_KEY),
          firebaseAuth: firebaseAuthStatus === "valid",
          firebaseAuthStatus,
          origins: Boolean(env.ALLOWED_ORIGIN)
        }, 200, headers);
      }


      // Получение статистики.
      if (request.method === "GET" && path === "/stats") {
        if (!env.ADMIN_KEY) {
          return json(
            { error: "admin_key_missing" },
            503,
            headers
          );
        }

        if (
          request.headers.get("X-Admin") !== env.ADMIN_KEY
        ) {
          return json(
            { error: "forbidden" },
            403,
            headers
          );
        }

        return await getStatistics(env, headers);
      }


      // Все остальные запросы должны быть POST.
      if (path !== "/") {
        return json(
          { error: "not_found" },
          404,
          headers
        );
      }

      if (request.method !== "POST") {
        return json(
          { error: "method_not_allowed" },
          405,
          headers
        );
      }


      // Проверка ключа сайта.
      if (!env.SITE_KEY) {
        return json(
          { error: "site_key_missing" },
          503,
          headers
        );
      }

      if (
        request.headers.get("X-Key") !== env.SITE_KEY
      ) {
        return json(
          { error: "forbidden" },
          403,
          headers
        );
      }


      // Каждый запрос с сайта должен иметь действующую Google-сессию
      // с подтверждённым email. Email проверяется на стороне Firebase.
      let user;
      try {
        user = await verifyFirebaseUser(env, request);
      } catch (error) {
        if (error.message === "firebase_api_key_missing") {
          return json({ error: "firebase_api_key_missing" }, 503, headers);
        }
        return json({ error: error.message || "firebase_auth_failed" }, 401, headers);
      }

      // Ограничение размера запроса.
      const contentLength = Number(
        request.headers.get("Content-Length") || 0
      );

      if (contentLength > MAX_BODY) {
        return json(
          { error: "request_too_large" },
          413,
          headers
        );
      }

      const rawBody = await request.text();

      if (
        new TextEncoder().encode(rawBody).length > MAX_BODY
      ) {
        return json(
          { error: "request_too_large" },
          413,
          headers
        );
      }


      // Разбор JSON.
      let body;

      try {
        body = JSON.parse(rawBody);
      } catch {
        return json(
          { error: "bad_json" },
          400,
          headers
        );
      }

      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
      ) {
        return json(
          { error: "invalid_body" },
          400,
          headers
        );
      }


      // Проверка типа сообщения.
      const kind = body.kind;

      if (!Object.prototype.hasOwnProperty.call(TITLES, kind)) {
        return json(
          { error: "invalid_kind" },
          400,
          headers
        );
      }


      // Проверка текста.
      if (
        typeof body.text !== "string" ||
        !body.text.trim()
      ) {
        return json(
          { error: "empty_text" },
          400,
          headers
        );
      }

      const text = body.text;

      if (text.length > MAX_TEXT) {
        return json(
          { error: "text_too_long" },
          413,
          headers
        );
      }


      // Проверка данных статистики.
      let stored = false;

      if (kind === "log") {
        if (
          !body.data ||
          typeof body.data !== "object" ||
          Array.isArray(body.data)
        ) {
          return json(
            { error: "invalid_statistics_data" },
            400,
            headers
          );
        }

        await saveStatistics(
          env,
          body.data,
          text,
          user
        );

        stored = true;
      }


      // Отправка сообщения в Telegram.
      const accountText = `Google: ${user.email}\nUID: ${user.uid}\n\n${text}`;
      const messages = await sendTelegram(
        env,
        kind,
        accountText
      );


      // Успешный ответ.
      return json({
        ok: true,
        stored,
        telegramSent: true,
        messages
      }, 200, headers);

    } catch (error) {
      console.error(
        "Worker error:",
        error.message || error
      );

      if (error.message === "kv_not_configured") {
        return json(
          { error: "kv_not_configured" },
          503,
          headers
        );
      }

      if (error.message === "data_too_large") {
        return json(
          { error: "data_too_large" },
          413,
          headers
        );
      }

      if (error.message === "firebase_token_missing" ||
          error.message === "firebase_token_invalid" ||
          error.message === "firebase_email_not_verified" ||
          error.message === "google_provider_required") {
        return json({ error: error.message }, 401, headers);
      }

      if (error.message === "telegram_not_configured") {
        return json(
          { error: "telegram_not_configured" },
          503,
          headers
        );
      }

      if (error.message === "telegram_failed") {
        return json(
          { error: "telegram_failed" },
          502,
          headers
        );
      }

      return json(
        { error: "internal_server_error" },
        500,
        headers
      );
    }
  }
};
