// Hash router: routes = { '/': renderFn, ... }. Each render fn receives (container) and may return a cleanup fn.
export function startRouter(routes, container, onChange) {
  let cleanup;
  const run = () => {
    const path = location.hash.replace(/^#/, '').split('?')[0] || '/';
    const [name, ...rest] = path.split('/').filter(Boolean);
    const key = '/' + (name ?? '');
    cleanup?.();
    container.replaceChildren();
    const render = routes[key] ?? routes['/'];
    cleanup = render(container, rest);
    onChange?.(key);
    window.scrollTo({ top: 0 });
  };
  window.addEventListener('hashchange', run);
  run();
}

export const navigate = (path) => {
  if (location.hash === '#' + path) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#' + path;
};
