// Cloudflare Pages Function: enrichit les liens ?produit=... pour les aperçus WhatsApp/Facebook.
export async function onRequest(context) {
  const requestUrl = new URL(context.request.url);
  const productId = requestUrl.searchParams.get("produit");
  const response = await context.next();
  if (!productId || !/^[A-Za-z0-9_-]{1,128}$/.test(productId) || !response.ok) return response;

  try {
    const configResponse = await fetch(new URL("/firebase-config.js", requestUrl.origin));
    const configText = await configResponse.text();
    const projectId = configText.match(/projectId:\s*"([^"]+)"/)?.[1];
    const databaseId = configText.match(/databaseId\s*=\s*"([^"]+)"/)?.[1] || "(default)";
    const apiKey = configText.match(/apiKey:\s*"([^"]+)"/)?.[1];
    if (!projectId || !apiKey) return response;

    const endpoint = "https://firestore.googleapis.com/v1/projects/" +
      encodeURIComponent(projectId) + "/databases/" + encodeURIComponent(databaseId) +
      "/documents/products/" + encodeURIComponent(productId) + "?key=" + encodeURIComponent(apiKey);
    const productResponse = await fetch(endpoint);
    if (!productResponse.ok) return response;
    const document = await productResponse.json();
    const fields = document.fields || {};
    const value = (key) => fields[key]?.stringValue || "";
    const title = (value("name") || "Article CÉLESTE MARKET").slice(0, 100);
    const description = (value("description") || value("subtitle") || "Découvrez cet article sur CÉLESTE MARKET.").slice(0, 220);
    const image = /^https:\/\//i.test(value("imageUrl"))
      ? value("imageUrl")
      : new URL("/embleme-celeste-officiel.webp", requestUrl.origin).href;
    const safe = (text) => String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = await response.text();
    const metadata = [
      '<meta property="og:type" content="product">',
      '<meta property="og:site_name" content="CÉLESTE MARKET">',
      '<meta property="og:title" content="' + safe(title) + ' | CÉLESTE MARKET">',
      '<meta property="og:description" content="' + safe(description) + '">',
      '<meta property="og:image" content="' + safe(image) + '">',
      '<meta property="og:url" content="' + safe(requestUrl.href) + '">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="twitter:title" content="' + safe(title) + ' | CÉLESTE MARKET">',
      '<meta name="twitter:description" content="' + safe(description) + '">',
      '<meta name="twitter:image" content="' + safe(image) + '">'
    ].join("\n");
    const updated = html.replace("</head>", metadata + "\n</head>");
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("etag");
    headers.set("content-type", "text/html; charset=utf-8");
    return new Response(updated, { status: response.status, headers });
  } catch {
    return response;
  }
}
