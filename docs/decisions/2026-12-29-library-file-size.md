# 2026-12-29: A Biblioteca file up to 200 MB on a computer, 50 MB on a phone

Decided by: the owner (2026-12-29, «vamos fazer o limite de 50mb para o mobile e no computador limitar para 200mb», sending an 80 MB handout from a Mac). It changes the file size of `docs/decisions/2026-12-29-library-files.md`.

- **The limit follows the device.** A device whose main pointer is fine (`(pointer: fine)`: a mouse or a trackpad) is a computer and reads a file up to 200 MB; any other, a phone or a tablet, up to 50 MB, whose memory a larger file can exhaust. «Enviar texto» says the limit of the device in use, and a phone that refuses a larger file says the computer takes up to 200 MB.
- **Nothing else changes.** The file is still read on the device and never reaches og-lab-be; the text's limits (2,000,000 characters, 300 chapters, 300 images, 70 % of a PDF's pages with text) and the images' (5 MB each after reduction, 300 per hour) stay as library v1 and media v1 set them.
