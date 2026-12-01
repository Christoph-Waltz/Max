const HOSTS = new Set(["x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]);

export const cleanName = s => String(s ?? "").trim().replace(/\s+/g, " ");

export const normalizeName = s =>
    cleanName(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function uniqueNames(names) {
    const seen = new Set();
    return names.filter(name => {
        const key = normalizeName(name);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

export function parseLink(raw) {
    let url;
    try { url = new URL(String(raw ?? "").trim()); } catch { return null; }
    if (!HOSTS.has(url.hostname.toLowerCase())) return null;

    const match = url.pathname.match(/^\/(?:([A-Za-z0-9_]{1,15})|i(?:\/web)?)\/status\/(\d+)/);
    if (!match) return null;

    const user = match[1] ?? "i";
    return { postId: match[2], link: `https://x.com/${user}/status/${match[2]}` };
}