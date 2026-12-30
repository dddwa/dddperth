# Features

What the site can do, how a conference switches each part on, and what personal data it stores. Update this when you add or remove a feature, or change what one stores.

"Manifest" is the conference layer's `manifest.ts`, and "year config" is `config/years/<year>.ts`. The field comments in `libs/conference-config/src/` have the details.

## Public site

| Feature | URLs | Switched on by |
|---|---|---|
| Home page | `/` | Always on. Text comes from the manifest's `homepage` |
| Content pages | `/<slug>` | An MDX file in `content/pages/` |
| Blog | `/blog`, `/blog/:slug`, `/blog/rss.xml` | Always on. The manifest's `blog.legacyHosts` redirects an old blog domain |
| Agenda | `/agenda/:year?`, `/agenda/:year?/talk/:id` | Year config: `sessions` and `agendaPublishedDateTime` |
| My agenda | `/agenda/my`, `/agenda/my.ics` | The current year's agenda, once published from Sessionize |
| Sponsors | `/sponsors/:year?` | Year config: `sponsors` |
| Talk voting | `/voting` | Year config: `talkVotingDates`. See [voting.md](voting.md) |
| Feedback | `/feedback` | Year config: `feedbackOpenUntilDateTime`. Opens on conference day |
| Events | `/events/:slug`, home page list | Publishing one at `/admin/events` |
| Competitions | `/competition/:slug` | Manifest: `competitions`. See [hidden-forms.md](hidden-forms.md) |
| Surveys | `/survey/:slug` | Manifest: `surveys`. See [hidden-forms.md](hidden-forms.md) |
| Run sheets | `/runsheets`, `/runsheets/bump-in` | Manifest: `runsheets` and `runsheets.bumpIn`. Public, and closes the Monday after the conference |
| Ticket sharing | `/share` | Year config: `sharecast` and a Tito `ticketInfo` |

Smaller display options are in the manifest's `public.features`.

## Signed-in portals

Sign-in is by emailed link, and access is checked again on every request.

| Feature | URL | Who gets in | Switched on by |
|---|---|---|---|
| Sponsor portal | `/sponsor-portal` | Contacts of an active sponsor, synced from Jira | Manifest: `sponsorPortal`. See [SPONSOR_PORTAL_SETUP.md](../website/SPONSOR_PORTAL_SETUP.md) |
| Speaker portal | `/speaker-portal` | Contacts of an active speaker, synced from Sessionize | Manifest: `speakerPortal` |
| Meet the Experts | In both portals and the agenda | As above | Manifest: `meetTheExperts`, or slots set at `/admin/settings/speakers` |

## Admin

Everything under `/admin` needs an email on the `auth_allowlist` table. See [ADMIN_SETUP.md](../website/ADMIN_SETUP.md).

| Page | What it's for |
|---|---|
| `/admin/voting` | Voting progress, results and agenda planning |
| `/admin/agenda-shortlist` | How many people picked each talk |
| `/admin/events` | Create, edit and delete events |
| `/admin/feedback` | Conference and talk feedback, with export |
| `/admin/competitions`, `/admin/surveys` | Entries and responses, with export |
| `/admin/sponsors` | Sponsor sync, follow-up, feedback and exhibitor export |
| `/admin/speakers` | Speaker sync, follow-up, Meet the Experts scheduling and export |
| `/admin/volunteers` | Volunteer roster |
| `/admin/settings` | Date override, speaker and volunteer settings. Announcements are only shown by a conference's own mobile app, if it has one |

`/admin/content` is a placeholder.

## Personal data

Stored in D1 unless noted. **Nothing here expires by itself**, so each conference needs to decide how long to keep it. The exception is sponsor and speaker contacts, which go when a sync finds they've been removed from Jira or Sessionize.

| Feature | Stored |
|---|---|
| Admin and portal sign-in | Email, sign-in times, browser user agent |
| Voting, my agenda | A random ID per browser, not a name or email |
| Feedback | Answers, a random ID per browser, and an email if given |
| Competitions | Name, email, answer, when the terms were accepted |
| Surveys | Answers, and an email if given |
| Events | Email of the admin who last saved it |
| Sponsor portal | Contact emails, company profile, logistics and feedback. Logos are in R2 |
| Speaker portal | Contact emails, name, bio, dietary requirements, session preferences, RSVPs |
| Volunteers | Name, email, roles and shifts |
