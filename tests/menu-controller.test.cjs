const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('Escape closes the focused menu level and restores focus to its opener', () => {
  const documentListeners = {};
  const document = {
    activeElement: null,
    addEventListener: (name, handler) => { documentListeners[name] = handler; }
  };
  function item(kind, parent = null) {
    const classes = new Set([kind]);
    const title = {
      attributes: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener() {},
      focus() { document.activeElement = this; },
      closest() { return classes.has('is-open') ? result : parent; }
    };
    const result = {
      title,
      classList: { contains: value => classes.has(value), add: value => classes.add(value), remove: value => classes.delete(value) },
      querySelector: () => title,
      querySelectorAll: () => [],
      closest: () => classes.has('is-open') ? result : parent
    };
    return result;
  }
  const top = item('menu-item');
  const nested = item('submenu-item', top);
  const root = {
    querySelectorAll(selector) {
      if (selector === ':scope > .menu-item.has-submenu') return [top];
      if (selector === '.submenu-item.has-submenu') return [nested];
      if (selector === '.is-open') return [top, nested].filter(entry => entry.classList.contains('is-open'));
      return [];
    },
    contains: () => true,
    addEventListener() {}
  };
  document.querySelector = () => root;
  const window = {};
  vm.runInNewContext(fs.readFileSync('Script/MenuController.js', 'utf8'), { window, document });
  window.MenuController.init();
  top.classList.add('is-open');
  nested.classList.add('is-open');
  document.activeElement = { closest: () => nested };
  let prevented = false;
  const escape = { key: 'Escape', preventDefault() { prevented = true; } };
  documentListeners.keydown(escape);
  assert.equal(document.activeElement, nested.title);
  assert.equal(nested.classList.contains('is-open'), false);
  assert.equal(top.classList.contains('is-open'), true);
  assert.equal(nested.title.attributes['aria-expanded'], 'false');
  assert.equal(prevented, true);
  documentListeners.keydown(escape);
  assert.equal(document.activeElement, top.title);
  assert.equal(top.classList.contains('is-open'), false);
  assert.equal(top.title.attributes['aria-expanded'], 'false');
});
