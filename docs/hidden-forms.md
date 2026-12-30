# Hidden forms: competitions and surveys

`/competition/:slug` and `/survey/:slug` are defined in config, not MDX: the conference layer's `config/competitions.ts` and `config/surveys.ts`, through the manifest's optional `competitions` and `surveys`.

They're kept out of search three ways: no nav link or sitemap entry, `noindex` as both a meta tag and an `X-Robots-Tag` header, and a 404 for an unknown slug. The URL is the only thing keeping people out, so give a competition's slug a random suffix.

Both use the shared honeypot and minimum-fill-time checks (`looksLikeSpam`), which pretend to succeed when tripped. Competitions also allow one entry per *normalised* email (`emailKey` folds `+tags` and Gmail dots). Surveys refuse a submission that answers nothing.

Results and `.xlsx` exports are at `/admin/competitions` and `/admin/surveys`.
