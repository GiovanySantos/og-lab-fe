# 2026-12-24: A deploy whose CI a newer push cancelled ends green

Decided by: owner (asked, after two merges into `dev` 24 seconds apart turned the first one's «Deploy Cloudflare» red, for the pipeline not to go red in that case, 2026-12-24).

- `ci.yml` cancels a running CI when another push reaches the same branch, so the first of two quick merges into `dev` ends with a cancelled CI and a failed «CI passed». Its «Deploy Cloudflare» run used to fail there, though nothing was wrong and the newer commit deployed both changes (#96 and #97 on 2026-12-24, #91 and #93 on 2026-12-23).
- Now the `wait-for-ci` job ends green with a notice, and skips the build and the deploy, when the commit's last CI run was cancelled and the branch already moved on. The newer commit contains this one, so its own CI tests it and its own run deploys it.
- Still red: a CI that failed, a cancelled CI on a commit that is still the branch's last, and a CI that does not finish in 35 minutes. Nothing is ever deployed without a green «CI passed» on the deployed commit.
