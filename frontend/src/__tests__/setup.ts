import '@testing-library/jest-dom';
import 'vitest-axe/extend-expect';

// Set default language to Vietnamese so all test assertions match VI translations.
localStorage.setItem('tera-lang', 'vi');

// jsdom polyfills
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

window.scrollTo = () => {};

// @xyflow/react measures its pane with ResizeObserver; jsdom has none, so
// every canvas surface (map pages, fate threads, relationship web) needs a
// no-op stand-in to mount under vitest.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverStub;
