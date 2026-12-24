# 2026-12-24: Images in the creators' rooms

Decided by: the owner (2026-12-24, «faltou permitir imagem no chat do criador de conteúdo», after asking for the same borderless look in every tab on 2026-12-23).

- **The same as the discussions.** The room of a creator's space takes the images of [2026-12-23-discussion-images.md](2026-12-23-discussion-images.md) as they are: one image of media v1 (`use=message`) per message, the same `image` key, `imageId` when posting, `message.created-image.json` and `image-unusable.json` with the same body, a message that may be only an image, an image that never changes while its text can be edited, the shared composer with «Anexar foto» and pasting, and the same look (the photo alone, with the app's standard rounded corners, no frame, header or footer, the time over it, a caption as its own bubble, a tap for the full-screen viewer). The creator's photo carries «Criador» over its corner, where a bubble would carry it in its header. Contract: `contracts/creator-rooms/v1/`, readings chosen 9.
- **Who reads it.** Whoever may read the room now, decided again on every read, and the admins while the message has an open report, so «Denúncias» shows it, even while the space is paused. A pause keeps the images and they come back with the room; deleting a message (its author, the creator, «Denúncias»), the space or the author's account deletes them at once.
- **The lists.** A room whose newest message is only a photo shows «Foto» in Parceiros' lists, as Início does for the diaries.
- Photos only: videos stay in the masters' classes (2026-12-23).
