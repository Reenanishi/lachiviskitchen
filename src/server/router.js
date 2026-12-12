// Minimal router: add(method, '/path/:param', handler). Handlers get (ctx) and return a Response or plain data.

export class Router {
  constructor() {
    this.routes = [];
  }

  add(method, path, handler, options = {}) {
    const keys = [];
    const pattern = new RegExp(
      '^' + path.replace(/:([A-Za-z]+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$',
    );
    this.routes.push({ method, pattern, keys, handler, options });
    return this;
  }

  get(path, handler, options) { return this.add('GET', path, handler, options); }
  post(path, handler, options) { return this.add('POST', path, handler, options); }
  put(path, handler, options) { return this.add('PUT', path, handler, options); }
  delete(path, handler, options) { return this.add('DELETE', path, handler, options); }

  /** Returns { route, params } | { methodNotAllowed: true } | null */
  match(method, pathname) {
    let pathMatched = false;
    for (const route of this.routes) {
      const m = route.pattern.exec(pathname);
      if (!m) continue;
      pathMatched = true;
      if (route.method !== method) continue;
      const params = {};
      route.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
      return { route, params };
    }
    return pathMatched ? { methodNotAllowed: true } : null;
  }
}
