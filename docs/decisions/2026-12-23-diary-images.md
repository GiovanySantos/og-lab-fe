# 2026-12-23: Images in the diaries' messages

Decided by: the owner (from the approved «Diários» images prototype, 2026-12-23).

- **One image per message.** A diary message may carry one image of media v1 (`use=message`), sent first with `POST /media/images` and attached when the message is posted. The image of a message never changes; its text can still be edited. Contract: `contracts/diaries/v1/`, readings chosen 19.
- **A message may be only an image.** With an image the text may be empty; without one it stays 1 to 4000 characters.
- **The photo is the message.** No frame, no header or footer around it: the image alone, with the app's standard rounded corners, and the time over the photo, as WhatsApp shows one. A caption shows as its own text bubble under the photo. A tap opens the photo in a full-screen viewer. On the phone, the attach button sits inside the text box. The same look holds in every tab that will show images.
- **Images are never public.** The public routes carry no image: a message that is only an image is left out of the public pages, and a message with text and an image shows its text alone. Whoever may view the diary sees its images, decided again by og-lab-be on every read.
- **Admins see reported images.** While a message has an open report, the admins read its image, so «Denúncias» shows it with the text.
- Deleting a message deletes its image at once, whoever deletes it (media v1, readings chosen 3). A pause of the uploads stops new uploads only; an image already sent can still be posted.
- **Discussões come next with the same shape**: the same `image` key, the same rules and the same look, in an amendment of `contracts/discussions/v1/`. Until then, the report entries of discussions and rooms carry `image: null`.
