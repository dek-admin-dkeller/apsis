# Security policy

## What Apsis is, from a security point of view

Apsis is a static website. It has no server of its own, no accounts, no analytics and no
database. It stores only the visitor's own settings in their browser (`localStorage`). The
outside services the page talks to, and when, are listed in [docs/DATA.md](docs/DATA.md) and
in [CLAUDE.md](CLAUDE.md) ("Outside services"). Your location is used only after you agree in the
app and in the browser's own prompt. It is stored only in your browser and is never put in a
share link.

## Supported versions

Only the live site (<https://dek-admin-dkeller.github.io/apsis/>) and the `main` branch are
supported. Fixes are deployed to the live site as soon as they are merged.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem. Report it privately through
GitHub: on the repository's **Security** tab, choose **Report a vulnerability**. Include what
you found, how to reproduce it, and what an attacker could do with it.

We are a small student team. We aim to acknowledge a report within 7 days, and we will keep you
informed while we work on a fix. Thank you for helping keep Apsis and its visitors safe.
