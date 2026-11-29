const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
/** @type {Record<string, string>} */
const TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
};

function randomDelay(/** @type {number} */ min, /** @type {number} */ max) {
  return min + Math.random() * (max - min);
}

function productsDelay() {
  return Math.random() < 0.35 ? randomDelay(0, 30) : randomDelay(250, 900);
}
const USER_DELAY = [200, 999];
const CART_READ_DELAY = [100, 600];
const CART_WRITE_DELAY = [50, 800];
const PAYMENT_SESSION_DELAY = [400, 999];
const ORDER_DELAY = [100, 400];
const LOGIN_DELAY = [100, 300];

const ORDER_HISTORY_DELAY = [100, 500];

const ORDER_COUNT = 6;
const ORDER_STATUSES = ['Delivered', 'Shipped', 'Processing', 'Returned', 'Cancelled'];
const PAYMENT_METHODS = ['Visa', 'Mastercard', 'PayPal', 'Apple Pay'];
const OTHER_ORDER_COLUMNS = ['Date', 'Items', 'Total', 'Status', 'Payment'];

const randomInt = (/** @type {number} */ min, /** @type {number} */ max) =>
  min + Math.floor(Math.random() * (max - min + 1));

/** Unique random order numbers, sorted ascending, so the last one is the latest order. */
function randomOrderNumbers(/** @type {number} */ count) {
  const numbers = new Set();
  while (numbers.size < count) numbers.add(randomInt(1000, 9999));
  return [...numbers].sort((a, b) => a - b).map((n) => `#${n}`);
}

function generateOrderHistory() {
  const products = readProducts();
  const orderNumbers = randomOrderNumbers(ORDER_COUNT);
  const date = new Date();
  date.setDate(date.getDate() - randomInt(0, 5));

  const orders = [];
  for (let i = orderNumbers.length - 1; i >= 0; i--) {
    const items = randomInt(1, 4);
    let total = 0;
    for (let n = 0; n < items; n++)
      total += products[randomInt(0, products.length - 1)].price;

    orders.unshift({
      order: orderNumbers[i],
      date: date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      items,
      total: `$${total.toFixed(2)}`,
      status: ORDER_STATUSES[randomInt(0, ORDER_STATUSES.length - 1)],
      payment: PAYMENT_METHODS[randomInt(0, PAYMENT_METHODS.length - 1)],
    });
    date.setDate(date.getDate() - randomInt(3, 20));
  }
  return orders;
}

function shuffle(/** @type {any[]} */ list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** @type {Record<string, { password: string }>} */
const USERS = { Shopper: { password: 'test123' } };

/** @type {Map<string, string>} */
const sessions = new Map();

function currentUser(/** @type {http.IncomingMessage} */ req) {
  const match = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || '');
  const username = match ? sessions.get(match[1]) : undefined;
  return username && USERS[username] ? { username } : null;
}

function readJson(/** @type {http.IncomingMessage} */ req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(body));
      } catch {
        resolve({});
      }
    });
  });
}

/** @type {Map<string, string[]>} */
const carts = new Map();
/** @type {Map<string, string>} */
const paymentSessions = new Map();

/** @returns {{ id: string, name: string, description: string, price: number, image: string }[]} */
function readProducts() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'products.json'), 'utf8'));
}

function sendJson(
  /** @type {http.ServerResponse} */ res,
  /** @type {number[]} */ [min, max],
  /** @type {() => unknown} */ getBody,
) {
  setTimeout(
    () => {
      res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify(getBody()));
    },
    randomDelay(min, max),
  );
}

function handleCart(
  /** @type {http.IncomingMessage} */ req,
  /** @type {http.ServerResponse} */ res,
  /** @type {string} */ pathname,
) {
  const cartId = req.headers['x-cart-id'];
  if (typeof cartId !== 'string' || !cartId) {
    res
      .writeHead(400, { 'Content-Type': 'application/json' })
      .end('{"error":"Missing X-Cart-Id header"}');
    return;
  }
  const ids = () => carts.get(cartId) || [];
  const items = () => {
    const products = readProducts();
    return ids().flatMap((id) => products.filter((p) => p.id === id));
  };
  const productId = pathname.startsWith('/api/cart/')
    ? decodeURIComponent(pathname.slice('/api/cart/'.length))
    : '';

  if (req.method === 'GET' && pathname === '/api/cart')
    return sendJson(res, CART_READ_DELAY, items);

  if (req.method === 'POST' && productId) {
    return sendJson(res, CART_WRITE_DELAY, () => {
      if (!ids().includes(productId) && readProducts().some((p) => p.id === productId)) {
        carts.set(cartId, [...ids(), productId]);
      }
      return items();
    });
  }

  if (req.method === 'DELETE') {
    return sendJson(res, CART_WRITE_DELAY, () => {
      carts.set(cartId, productId ? ids().filter((id) => id !== productId) : []);
      return items();
    });
  }

  res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"Not found"}');
}

function handleCheckout(
  /** @type {http.IncomingMessage} */ req,
  /** @type {http.ServerResponse} */ res,
  /** @type {string} */ pathname,
) {
  const cartId = req.headers['x-cart-id'];
  const fail = (/** @type {number} */ status, /** @type {string} */ error) =>
    res
      .writeHead(status, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ error }));
  if (typeof cartId !== 'string' || !cartId) return fail(400, 'Missing X-Cart-Id header');
  if (req.method !== 'POST') return fail(404, 'Not found');

  if (pathname === '/api/payment-authorization') {
    return sendJson(res, PAYMENT_SESSION_DELAY, () => {
      const token = Math.random().toString(36).slice(2);
      paymentSessions.set(cartId, token);
      return { status: 'approved', token };
    });
  }

  if (!currentUser(req)) return fail(401, 'Please log in to place an order');
  if (req.headers['x-payment-token'] !== paymentSessions.get(cartId))
    return fail(400, 'Invalid payment session');
  if (!(carts.get(cartId) || []).length) return fail(400, 'Cart is empty');
  return sendJson(res, ORDER_DELAY, () => {
    carts.set(cartId, []);
    paymentSessions.delete(cartId);
    return { ok: true };
  });
}

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');

    if (url.pathname === '/api/cart' || url.pathname.startsWith('/api/cart/')) {
      handleCart(req, res, url.pathname);
      return;
    }

    if (url.pathname === '/api/payment-authorization' || url.pathname === '/api/orders') {
      handleCheckout(req, res, url.pathname);
      return;
    }

    if (url.pathname === '/api/products') {
      const delay = productsDelay();
      const query = (url.searchParams.get('q') || '').trim().toLowerCase();
      setTimeout(() => {
        fs.readFile(path.join(__dirname, 'products.json'), 'utf8', (err, data) => {
          if (err) {
            res
              .writeHead(500, { 'Content-Type': 'application/json' })
              .end('{"error":"Could not load products"}');
            return;
          }
          /** @type {{ name: string }[]} */
          let products = JSON.parse(data);
          if (query) {
            products = products.filter((p) => p.name.toLowerCase().includes(query));
          }
          res
            .writeHead(200, { 'Content-Type': 'application/json' })
            .end(JSON.stringify(products));
        });
      }, delay);
      return;
    }

    if (url.pathname === '/api/login' && req.method === 'POST') {
      readJson(req).then(
        (/** @type {{ username?: string, password?: string }} */ body) => {
          setTimeout(
            () => {
              const typed = (body.username || '').trim().toLowerCase();
              const username = Object.keys(USERS).find(
                (name) => name.toLowerCase() === typed,
              );
              if (!username || USERS[username].password !== body.password) {
                res
                  .writeHead(401, { 'Content-Type': 'application/json' })
                  .end(JSON.stringify({ error: 'Wrong username or password' }));
                return;
              }
              const token =
                Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
              sessions.set(token, username);
              res
                .writeHead(200, {
                  'Content-Type': 'application/json',
                  'Set-Cookie': `session=${token}; Path=/; HttpOnly; SameSite=Lax`,
                })
                .end(JSON.stringify({ username }));
            },
            randomDelay(LOGIN_DELAY[0], LOGIN_DELAY[1]),
          );
        },
      );
      return;
    }

    if (url.pathname === '/logout') {
      res
        .writeHead(302, { 'Set-Cookie': 'session=; Path=/; Max-Age=0', Location: '/' })
        .end();
      return;
    }

    if (url.pathname === '/api/user') {
      const user = currentUser(req);
      setTimeout(
        () => {
          if (!user) {
            res
              .writeHead(401, { 'Content-Type': 'application/json' })
              .end('{"error":"Not logged in"}');
            return;
          }
          res
            .writeHead(200, { 'Content-Type': 'application/json' })
            .end(JSON.stringify({ username: user.username }));
        },
        randomDelay(USER_DELAY[0], USER_DELAY[1]),
      );
      return;
    }

    if (url.pathname === '/api/order-history') {
      const user = currentUser(req);
      setTimeout(
        () => {
          if (!user) {
            res
              .writeHead(401, { 'Content-Type': 'application/json' })
              .end('{"error":"Not logged in"}');
            return;
          }
          const orders = generateOrderHistory();
          const latest = orders[orders.length - 1];
          res
            .writeHead(200, { 'Content-Type': 'application/json' })
            .end(
              JSON.stringify({
                columns: ['Order', ...shuffle(OTHER_ORDER_COLUMNS)],
                orders: shuffle(orders),
                latest: { order: latest.order, total: latest.total },
              }),
            );
        },
        randomDelay(ORDER_HISTORY_DELAY[0], ORDER_HISTORY_DELAY[1]),
      );
      return;
    }

    if ((url.pathname === '/' || url.pathname === '/index.html') && currentUser(req)) {
      res.writeHead(302, { Location: '/inventory.html' }).end();
      return;
    }

    let file = url.pathname;
    if (file === '/') file = '/index.html';
    const fullPath = path.join(__dirname, path.normalize(file));

    fs.readFile(fullPath, (err, data) => {
      if (err) {
        res.writeHead(404).end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(fullPath)] || 'text/plain',
      });
      if (path.extname(fullPath) === '.html' && currentUser(req)) {
        res.end(
          String(data)
            .replace('data-testid="orders-link" hidden', 'data-testid="orders-link"')
            .replace('data-testid="place-order" hidden', 'data-testid="place-order"'),
        );
        return;
      }
      res.end(data);
    });
  })
  .listen(PORT, () => console.log(`http://localhost:${PORT}`));
