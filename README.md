# QAREEB - قريب

Everything this Whacka app holds, downloaded on 2026-12-12.

- `code/`: the complete source code, nothing taken out (see `code/README.md`).
- `data/`: every record, one JSON file per collection; `data/_recycle-bin/` holds
  records deleted in the last 30 days; `data/index.csv` lists the collections.
- `people/`: `users.csv` lists everyone who signed up to the app, `team.csv` the
  app's team and staff logins, `groups.csv` every group and who is in it.
- `files/`: every file the app stored (pictures, sounds, documents, videos);
  `files/index.csv` maps each file's address to its place here, and
  `files/_failed.csv`, when it exists, lists any file that could not be downloaded.
- `chat/` (when the app has a built-in chat): `conversations.json` lists every
  conversation and who is in it, `messages.json` every message, oldest first.
- `payments/payments.json` (when the app took payments): every payment the app
  recorded, with its amount, currency, status and customer.

Passwords are not included: people set a new one on the new system.

Each record has its `id`, `createdAt`, `updatedAt` and `data`; `ownerId` when it
belongs to one person, `visibility` and `groupId` when the app limited who sees it,
`expiresAt` when it expires.

## Will it run somewhere else?

This code calls Whacka's servers for its data, sign-in, files, AI and payments.
Those servers stop on December 16, 2026, so after that the app will not run as it is.
The complete code, together with your data, is enough for a developer or another AI
tool to rebuild the app on another service.
