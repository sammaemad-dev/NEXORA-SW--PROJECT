class RO { observe() {} unobserve() {} disconnect() {} }
globalThis.ResizeObserver = globalThis.ResizeObserver ?? RO;
window.scrollTo = () => {};
window.print = () => {};
