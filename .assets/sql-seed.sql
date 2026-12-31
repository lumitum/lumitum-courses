CREATE TABLE customers (
    id     INTEGER PRIMARY KEY,
    name   TEXT NOT NULL,
    email  TEXT NOT NULL UNIQUE,
    city   TEXT,
    joined DATE NOT NULL
);
CREATE TABLE products (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    price    NUMERIC(8, 2) NOT NULL CHECK (price >= 0),
    stock    INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE orders (
    id          INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers (id),
    ordered_on  DATE NOT NULL,
    status      TEXT NOT NULL DEFAULT 'open'
);
CREATE TABLE order_items (
    order_id   INTEGER NOT NULL REFERENCES orders (id),
    product_id INTEGER NOT NULL REFERENCES products (id),
    quantity   INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(8, 2) NOT NULL,
    PRIMARY KEY (order_id, product_id)
);
INSERT INTO customers VALUES
    (1, 'Ada',    'ada@example.com',    'Turku',  '2001-01-15'),
    (2, 'Grace',  'grace@example.com',  'Oslo',   '2001-02-03'),
    (3, 'Linus',  'linus@example.com',  'Turku',  '2001-02-20'),
    (4, 'Edsger', 'edsger@example.com', NULL,     '2001-03-08'),
    (5, 'Barbara', 'barbara@example.com','Bergen', '2001-04-11');
INSERT INTO products VALUES
    (1, 'Green tea',   'tea',       4.50, 120),
    (2, 'Black tea',   'tea',       3.90,  80),
    (3, 'White tea',   'tea',       8.20,  15),
    (4, 'Teapot',      'equipment', 29.90,  6),
    (5, 'Tea cup',     'equipment',  7.50, 40),
    (6, 'Strainer',    'equipment',  5.00,  0),
    (7, 'Honey',       'food',       6.40, 25);
INSERT INTO orders VALUES
    (1, 1, '2001-05-01', 'shipped'),
    (2, 2, '2001-05-02', 'shipped'),
    (3, 1, '2001-05-02', 'shipped'),
    (4, 3, '2001-05-04', 'cancelled'),
    (5, 1, '2001-06-01', 'open'),
    (6, 5, '2001-06-03', 'open');
INSERT INTO order_items VALUES
    (1, 1, 2,  4.50), (1, 4, 1, 29.90),
    (2, 1, 1,  4.50), (2, 7, 2,  6.40),
    (3, 2, 3,  3.90),
    (4, 3, 1,  8.20),
    (5, 5, 4,  7.50), (5, 1, 1,  4.50),
    (6, 3, 2,  8.20), (6, 5, 2,  7.50);
