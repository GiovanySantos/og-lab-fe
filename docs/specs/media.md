# Images (media v1)

Design approved by the owner on 2026-12-21 (the design document «Imagens no OG Lab: desenho da infraestrutura»). The contract is [`contracts/media/v1/`](../../contracts/media/v1/README.md); the storage tile of «Dados» › «Saúde» is `storage` in [`contracts/data/v1/`](../../contracts/data/v1/README.md).

## What it is for

Members send a profile photo and, later, images in conversations (Diários first, then Discussões and the creators' rooms). Media v1 is the base both build on: sending an image and reading it back. Where an image is attached is each area's own contract.

## How an image travels

1. **The app reduces it.** Before sending, the app draws the photo on a canvas with its orientation applied, reduces it to 2048 pixels on the long side (512 for the profile photo) and encodes a new JPEG or WebP; HEIC becomes JPEG here. This only saves the member's data: the app never relies on it for privacy.
2. **og-lab-be checks and strips it.** It reads the type from the first bytes (JPEG, PNG or WebP; the declared type must agree), refuses animation and sides over 4096 pixels, and rebuilds the file from the parts that draw the image alone, dropping EXIF (with the GPS position), XMP, IPTC, comments, colour profiles and thumbnails. A file it cannot rebuild is refused.
3. **og-lab-be stores it** in the environment's private R2 bucket (`oglab-media-prod`, `oglab-media-beta`: no public URL, no CORS, no API key) under a random key, `img/<uuid>`, and writes one row in the environment's database with its owner, use, type, size, dimensions and state (`pending`, `attached`, `deleted`).
4. **It stays pending** for 24 hours, readable only by its sender, until an area attaches it; then it is readable by whoever that area allows, and always by its own account for the export of its data (reading 8, 2026-12-22), decided from the database on every request.
5. **It is removed** when replaced, when its message is deleted (by its author or the moderation), when it expires unattached, and when its account is erased after the grace period: it becomes unreadable at once, and an hourly job removes the file from R2 and then the row.

## Limits

1 MiB for a profile photo, 5 MiB for an image in a message, 30 images an hour per account, one image per message in the first versions. The free plan holds about 20,000 reduced photos (10 GiB of R2); the Worker requests are the tighter allowance, which is why the browser keeps an image for one day (`Cache-Control: private, max-age=86400`).

## Monitoring

«Dados» › «Saúde» gets an «Imagens» tile per environment: the account's R2 this month against the free tier (storage, writes, reads), the environment's bucket (size, objects, failed operations), the uploads by answer, and the two counts that mean the hourly removal has stopped. It warns at 80% of an allowance, at any failed operation and at any count of the removal above zero. The tile itself is built after its layout is approved.

## Delivery

1. This contract and the data v1 `storage` route (og-lab-fe).
2. og-lab-be: the image storage and sanitiser ports and their adapters, the database table and functions, `POST` and `GET /media/images`, the hourly removal and the `storage` route.
3. The profile photo, in both repositories, with `/media` added to the app's API paths and the hosting Worker.
4. Images in Diários, then Discussões and the creators' rooms, with reports and the moderation covering the image.
