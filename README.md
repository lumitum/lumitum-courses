# Lumitum Courses

Interactive online courses by [Lumitum Oy](https://www.lumitum.com): programming, web development, databases, servers and software engineering. The site is plain HTML and runs on GitHub Pages at <https://www.lumitum.com/lumitum-courses/>.

The first three episodes of every course are free. The others are encrypted and open with a licence key.

| Course | Episodes | Folder |
| --- | --- | --- |
| Learn C++ with Lumitum | 17 | `cpp/` |
| Learn JavaScript with Lumitum | 17 | `javascript/` |
| Learn PHP with Lumitum | 17 | `php/` |
| Learn Laravel with Lumitum | 17 | `laravel/` |
| Learn WordPress Plugins with Lumitum | 12 | `wordpress/` |
| Learn Drupal Modules with Lumitum | 12 | `drupal/` |
| Learn Databases with Lumitum | 17 | `databases/` |
| Learn Linux Server Maintenance with Lumitum | 22 | `linux/` |
| Learn Google Compute Engine with Lumitum | 17 | `gce/` |
| Learn Git with Lumitum | 12 | `git/` |
| Learn Software Engineering with Lumitum | 22 | `software/` |

## Structure

```
index.html            front page
<course>/index.html   course page
<course>/*.html       one page per episode
.assets/main.css      styles
.assets/main.js       editors, quizzes, exercises and the licence dialog
.assets/license.js    decryption, checkout address and price
.assets/download.js   offline copy for licence holders
.assets/runtimes/     Clang, PHP and PostgreSQL compiled for the browser
.nojekyll             makes GitHub Pages serve .assets/
```

There is no build step. Code that visitors write runs in their own browser.

## Preview

```bash
npx serve .
```

Opening the files directly from disk is not enough: browsers then block the scripts.

## Paid episodes

A paid page contains its title, summary, list of contents and the episode itself encrypted with AES-256-GCM. The browser decrypts it with the licence key. The key is not stored in this repository, and neither are the readable versions of the paid episodes.

**Never commit the licence key or a readable paid episode.** Anything that has once been pushed stays in the Git history.

## Rights

© Lumitum Oy. All rights reserved. The course material may not be copied, published or resold without permission. The runtimes in `.assets/runtimes/` have their own open source licences, listed in that folder.
