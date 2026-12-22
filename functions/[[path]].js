// Cloudflare Pages Function: aperçus Open Graph et photos des produits partagés.
async function firebaseConfig(origin) {
  const response = await fetch(new URL("/firebase-config.js", origin));
  const source = await response.text();
  return {
    projectId: source.match(/projectId:\s*"([^"]+)"/)?.[1],
    databaseId: source.match(/databaseId\s*=\s*"([^"]+)"/)?.[1] || "(default)",
    apiKey: source.match(/apiKey:\s*"([^"]+)"/)?.[1]
  };
}
async function getProduct(config, id) {
  const endpoint = "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(config.projectId) + "/databases/" + encodeURIComponent(config.databaseId) +
    "/documents/products/" + encodeURIComponent(id) + "?key=" + encodeURIComponent(config.apiKey);
  const response = await fetch(endpoint);
  if (!response.ok) return null;
  return response.json();
}
function safe(text) {
  return String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
export async function onRequest(context) {
  const requestUrl = new URL(context.request.url);
  const productId = requestUrl.searchParams.get("produit");
  const photoId = requestUrl.searchParams.get("photoProduit");
  const response = await context.next();
  if ((!productId && !photoId) || !/^[A-Za-z0-9_-]{1,128}$/.test(productId || photoId)) return response;

  try {
    const config = await firebaseConfig(requestUrl.origin);
    if (!config.projectId || !config.apiKey) return response;
    const product = await getProduct(config, productId || photoId);
    if (!product) return response;
    const fields = product.fields || {};

    if (photoId) {
      const encoded = fields.imageData?.stringValue ||
        fields.extraImages?.arrayValue?.values?.[0]?.stringValue || "";
      if (!encoded) return Response.redirect(new URL("/embleme-celeste-officiel.webp", requestUrl.origin), 302);
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new Response(bytes, {
        headers: {
          "content-type": "image/jpeg",
          "cache-control": "public, max-age=3600",
          "x-content-type-options": "nosniff"
        }
      });
    }

    const value = (key) => fields[key]?.stringValue || "";
    const title = (value("name") || "Article CÉLESTE MARKET").slice(0, 100);
    const description = (value("description") || value("subtitle") || "Découvrez cet article sur CÉLESTE MARKET.").slice(0, 220);
    const image = /^https:\/\//i.test(value("imageUrl"))
      ? value("imageUrl")
      : fields.imageData?.stringValue || fields.extraImages?.arrayValue?.values?.length
        ? new URL("/?photoProduit=" + encodeURIComponent(productId), requestUrl.origin).href
        : new URL("/embleme-celeste-officiel.webp", requestUrl.origin).href;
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
