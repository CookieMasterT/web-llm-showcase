// Resolves a public-directory asset path against the active Vite base.
//
// import.meta.env.BASE_URL is "/" in local dev and "/web-llm-showcase/" in
// the production build, so this is a no-op locally and prepends the Pages
// prefix in the built site. Runtime code must build asset URLs through this
// helper instead of hardcoding "/..." paths, which Vite does not rebase
// (unlike the asset references in index.html, which Vite rewrites at build
// time).
export function assetUrl(path) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;
}
