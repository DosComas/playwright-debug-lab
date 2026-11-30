/** @typedef {{ id: string, name: string, description: string, price: number, image: string }} Product */

const CART_ID_KEY = 'cart-id';
const cartId = sessionStorage.getItem(CART_ID_KEY) || crypto.randomUUID();
sessionStorage.setItem(CART_ID_KEY, cartId);

/** @type {Product[]} */
let confirmedCart = [];
const pendingRemovals = new Set();
/** @type {Product[]} */
let cart = [];
let cartLoaded = false;

function setConfirmedCart(/** @type {Product[]} */ items) {
  confirmedCart = items;
  cart = items.filter((item) => !pendingRemovals.has(item.id));
}

function el(
  /** @type {string} */ tag,
  /** @type {string} */ className,
  test = '',
  text = '',
) {
  const node = document.createElement(tag);
  node.className = className;
  if (test) node.dataset.testid = test;
  node.textContent = text;
  return node;
}

const money = (/** @type {number} */ n) => `$${n.toFixed(2)}`;

async function cartApi(path = '', method = 'GET') {
  const response = await fetch('/api/cart' + path, {
    method,
    headers: { 'X-Cart-Id': cartId },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function loadCart() {
  try {
    setConfirmedCart(await cartApi());
  } catch {
    setConfirmedCart([]);
  }
  cartLoaded = true;
  render();
}

function render() {
  const inCart = (/** @type {string} */ id) => cart.some((item) => item.id === id);

  document.querySelectorAll('[data-testid=shopping-cart-badge]').forEach((badge) => {
    badge.textContent = String(cart.length);
    /** @type {HTMLElement} */ (badge).hidden = cart.length === 0;
  });

  document.querySelectorAll('li[data-id]').forEach((li) => {
    const id = /** @type {HTMLElement} */ (li).dataset.id || '';
    const button = li.querySelector('button');
    if (!button) return;
    const added = inCart(id);
    button.textContent = added ? 'Remove' : 'Add';
    button.className = added ? 'remove' : '';
    button.dataset.testid = added ? 'remove' : 'add';
  });

  const list = document.getElementById('cart-list');
  if (list && cartLoaded) {
    list.replaceChildren(
      ...cart.map((item) => {
        const li = el('li', 'cart-item', 'cart-item');

        const image = el('div', 'cart-image', '', item.image);
        image.setAttribute('role', 'img');
        image.setAttribute('aria-label', item.name);

        const info = el('div', 'cart-info');
        info.append(
          el('h3', 'product-name', 'cart-item-name', item.name),
          el('p', 'product-desc', 'cart-item-desc', item.description),
        );

        const button = el('button', 'remove', 'remove', 'Remove');
        button.dataset.remove = item.id;

        li.append(
          image,
          info,
          el('div', 'product-price', 'cart-item-price', money(item.price)),
          button,
        );
        return li;
      }),
    );

    const count = document.getElementById('summary-count');
    const total = document.getElementById('total');
    if (count) count.textContent = String(confirmedCart.length);
    if (total)
      total.textContent = money(confirmedCart.reduce((sum, item) => sum + item.price, 0));

    const loading = document.getElementById('cart-loading');
    const empty = document.getElementById('cart-empty');
    const summaryBox = document.getElementById('cart-summary');
    if (loading) loading.hidden = true;
    if (empty) empty.hidden = cart.length > 0;
    if (summaryBox) summaryBox.hidden = cart.length === 0;
  }
}

async function changeCart(/** @type {string} */ path, /** @type {string} */ method) {
  try {
    setConfirmedCart(await cartApi(path, method));
  } catch {
    // Keep the last confirmed cart; render() below shows that state.
  }
  render();
}

async function removeFromCartPage(/** @type {string} */ id) {
  pendingRemovals.add(id);
  setConfirmedCart(confirmedCart);
  render();
  try {
    const items = await cartApi('/' + encodeURIComponent(id), 'DELETE');
    pendingRemovals.delete(id);
    setConfirmedCart(items);
  } catch {
    pendingRemovals.delete(id);
    setConfirmedCart(confirmedCart);
  }
  render();
}

document.addEventListener('click', (event) => {
  const target = /** @type {HTMLElement} */ (event.target);
  if (!(target instanceof HTMLButtonElement)) return;

  const product = /** @type {HTMLElement | null} */ (target.closest('li[data-id]'));
  if (product) {
    const id = product.dataset.id || '';
    const added = cart.some((item) => item.id === id);
    changeCart('/' + encodeURIComponent(id), added ? 'DELETE' : 'POST');
    return;
  }

  if (target.dataset.remove) {
    removeFromCartPage(target.dataset.remove);
    return;
  }

  if (target.id === 'place-order') {
    placeOrder();
  }
});

/** @type {string | null} */
let paymentToken = null;
let placingOrder = false;

async function startPaymentSession() {
  try {
    const response = await fetch('/api/payment-authorization', {
      method: 'POST',
      headers: { 'X-Cart-Id': cartId },
    });
    if (response.ok) {
      /** @type {{ status: string, token: string }} */
      const payment = await response.json();
      if (payment.status === 'approved') paymentToken = payment.token;
    }
  } catch {
    // No token on failure; placeOrder() won't proceed without one.
  }
}

async function placeOrder() {
  if (!paymentToken || placingOrder) return;

  placingOrder = true;
  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'X-Cart-Id': cartId, 'X-Payment-Token': paymentToken },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    location.href = '/order-complete.html';
  } catch {
    placingOrder = false;
  }
}

let latestRequest = 0;

async function loadProducts(query = '') {
  const list = document.getElementById('product-list');
  const status = document.getElementById('products-status');
  if (!list || !status) return;

  const requestId = ++latestRequest;
  list.setAttribute('aria-busy', 'true');

  try {
    const response = await fetch(
      '/api/products' + (query ? `?q=${encodeURIComponent(query)}` : ''),
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    /** @type {Product[]} */
    const products = await response.json();
    if (requestId !== latestRequest) return;

    list.replaceChildren(
      ...products.map((product) => {
        const li = el('li', 'product', 'inventory-item');
        li.dataset.id = product.id;

        const image = el('div', 'product-image', 'inventory-item-image', product.image);
        image.setAttribute('role', 'img');
        image.setAttribute('aria-label', product.name);

        const body = el('div', 'product-body', '');
        const footer = el('div', 'product-footer', '');
        footer.append(
          el('span', 'product-price', 'inventory-item-price', money(product.price)),
          document.createElement('button'),
        );
        body.append(
          el('h3', 'product-name', 'inventory-item-name', product.name),
          el('p', 'product-desc', 'inventory-item-desc', product.description),
          footer,
        );

        li.append(image, body);
        return li;
      }),
    );
    status.hidden = products.length > 0;
    status.classList.remove('error');
    status.textContent = query
      ? `No products match "${query}".`
      : 'No products available.';

    const count = document.getElementById('search-count');
    if (count) {
      count.replaceChildren();
      if (query && products.length > 0) {
        count.append(
          `${products.length} result${products.length === 1 ? '' : 's'} for `,
          el('strong', '', '', `"${query}"`),
        );
      }
    }
  } catch {
    if (requestId !== latestRequest) return;
    list.replaceChildren();
    status.hidden = false;
    status.textContent = 'Could not load products. Please try again later.';
    status.classList.add('error');
  } finally {
    if (requestId === latestRequest) list.removeAttribute('aria-busy');
  }
  render();
}

function setupSearch() {
  const search = /** @type {HTMLInputElement | null} */ (
    document.getElementById('search')
  );
  if (!search) return;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => loadProducts(search.value.trim()), 300);
  });
}

/** Keyboard support for the side menu: arrows, Home and End move between items. */
function setupMenu() {
  const menu = document.getElementById('menu');
  if (!menu) return;
  const items = () =>
    /** @type {HTMLElement[]} */ ([
      ...menu.querySelectorAll('[role=menuitem]:not([hidden])'),
    ]);

  // Move focus to the first item once the menu has finished sliding in.
  menu.addEventListener('toggle', (event) => {
    if (/** @type {ToggleEvent} */ (event).newState !== 'open') return;
    const focusFirst = () => items()[0]?.focus();
    if (menu.getAnimations().length > 0) {
      menu.addEventListener('animationend', focusFirst, { once: true });
    } else {
      requestAnimationFrame(focusFirst);
    }
  });

  menu.addEventListener('keydown', (event) => {
    const list = items();
    const current = list.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    /** @type {Record<string, number>} */
    const targets = {
      ArrowDown: current + 1,
      ArrowUp: current - 1,
      Home: 0,
      End: list.length - 1,
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    list[(targets[event.key] + list.length) % list.length]?.focus();
  });
}

async function loadOrders() {
  const status = /** @type {HTMLElement} */ (document.getElementById('orders-status'));
  const label = /** @type {HTMLElement} */ (document.getElementById('order-label'));
  const table = /** @type {HTMLElement} */ (document.getElementById('orders-table'));
  const head = /** @type {HTMLElement} */ (document.getElementById('orders-head'));
  const body = /** @type {HTMLElement} */ (document.getElementById('orders-body'));
  const loading = /** @type {HTMLElement} */ (document.getElementById('orders-loading'));

  try {
    const response = await fetch('/api/order-history');
    if (response.status === 401) {
      status.textContent = 'Please log in to see your orders.';
      status.hidden = false;
      return;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    /** @type {{ columns: string[], orders: Record<string, string | number>[], latest: { order: string, total: string } }} */
    const data = await response.json();

    head.replaceChildren(...data.columns.map((column) => el('th', '', '', column)));
    body.replaceChildren(
      ...data.orders.map((order) => {
        const row = el('tr', '', 'order-row');
        row.append(
          ...data.columns.map((column) =>
            el('td', '', '', String(order[column.toLowerCase()])),
          ),
        );
        return row;
      }),
    );

    label.replaceChildren(
      'Latest order ',
      el('span', '', 'latest-order-number', data.latest.order),
      ' total: ',
      el('span', '', 'latest-order-total', data.latest.total),
    );
    label.hidden = false;
    table.hidden = false;
  } catch {
    status.textContent = 'Could not load your orders. Please try again later.';
    status.classList.add('error');
    status.hidden = false;
  } finally {
    loading.hidden = true;
  }
}

render();
setupMenu();

if (document.getElementById('product-list')) {
  const productsLoaded = loadProducts().then(setupSearch);
  Promise.all([productsLoaded, loadCart()]).then(() => {
    const loading = document.getElementById('products-loading');
    if (loading) loading.hidden = true;
  });
} else if (document.getElementById('cart-list')) {
  loadCart();
  startPaymentSession();
} else if (document.getElementById('orders-table')) {
  loadCart();
  loadOrders();
} else {
  loadCart();
}
