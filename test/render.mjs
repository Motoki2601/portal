// Renders the real components with fictional data: jsdom for the DOM, Vite for TSX.
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://portal.example/' });
for (const name of ['window', 'document', 'history']) {
  Object.defineProperty(globalThis, name, { configurable: true, value: name === 'window' ? dom.window : dom.window[name] });
}
// jsdom has no dialogs.
dom.window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { act, createElement } = await import('react');
const { createRoot } = await import('react-dom/client');

// Modules listed in `stubs` (import specifier -> source) replace Firebase, so no test reaches a real service.
export async function startVite(stubs = {}) {
  const server = await createServer({
    configFile: false, logLevel: 'error', appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
    ssr: { noExternal: ['firebase'] },
    plugins: [{
      name: 'stubs', enforce: 'pre',
      resolveId: id => id in stubs ? `\0stub:${id}` : null,
      load: id => id.startsWith('\0stub:') ? stubs[id.slice(6)] : null,
    }],
  });
  return { load: path => server.ssrLoadModule(path), close: () => server.close() };
}

export function mount(Component) {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  return {
    container,
    text: () => container.textContent,
    render: props => act(async () => root.render(createElement(Component, props))),
    unmount: async () => { await act(async () => root.unmount()); container.remove(); },
  };
}

export { act };

export function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
