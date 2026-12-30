const apiOrigin = (process.env.NEXT_PUBLIC_API_ORIGIN || "").replace(/\/$/, "");
const guestStorage="bachat.guest.access.v1";
function storage(){
  const query=new URLSearchParams(location.search);
  return !location.pathname.startsWith("/app")||["demo","guest","code"].some(key=>query.has(key))?guestStorage:"bachat.access.v1";
}

export function access() {
  try { return JSON.parse(sessionStorage.getItem(storage())) || {}; }
  catch { return {}; }
}

export function enter(mode, value = "", section = "") {
  sessionStorage.setItem(guestStorage, JSON.stringify({mode, value}));
  location.assign("/app?"+(mode==="demo"?"demo=1":"guest=1")+(section?"#"+encodeURIComponent(section):location.hash));
}

export function request(path, {offline = false, ...options} = {}) {
  const {mode, value} = access();
  const headers = new Headers(options.headers);
  if (!offline && mode === "live") headers.set("X-Access-Code", value);
  if (!offline && mode === "byok") headers.set("X-Sarvam-Api-Key", value);
  const url = path.startsWith("/") ? apiOrigin + path : path;
  return fetch(url, {...options, headers, cache: "no-store"});
}
