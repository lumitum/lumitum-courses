# Vendored runtimes

These files are self-hosted on purpose: lessons keep working even if a CDN or package disappears.

| Folder | Package | Version | Licence |
| --- | --- | --- | --- |
| `clang/` | [`@yowasp/clang`](https://www.npmjs.com/package/@yowasp/clang) | 22.0.0-git20695-13 | Apache 2.0 with LLVM exceptions (LLVM), ISC (wrapper) |
| `php/` | [`php-wasm`](https://www.npmjs.com/package/php-wasm) | 0.2.0 (PHP 8.5) | Apache 2.0 (see `php/LICENSE`), PHP under the PHP License |
| `pglite/` | [`@electric-sql/pglite`](https://www.npmjs.com/package/@electric-sql/pglite) | 0.6.4 (PostgreSQL 19) | Apache 2.0 (see `pglite/LICENSE`), PostgreSQL under the PostgreSQL License |

`*.gzbin` files are plain gzip (`gzip -9 -n`). The odd extension stops web servers from
adding their own `Content-Encoding`; the browser unpacks them with `DecompressionStream`.
Upgrading is optional. After replacing files, run the tests (`tools/test.mjs` in the private folder).
