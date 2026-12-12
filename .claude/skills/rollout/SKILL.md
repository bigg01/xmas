---
name: rollout
description: Commit current changes to main, push, build and push the images to ghcr.io, and roll out to the Talos cluster (make rollout), then commit the pinned image digests.
disable-model-invocation: true
argument-hint: "[commit message]"
---

Roll out the current state of this repo to the Talos homelab cluster. The person typing `/rollout` has approved committing to `main`, pushing `main`, pushing images to ghcr.io and deploying to Talos. Do these steps in order and stop at the first failure, reporting what failed with its output.

1. **Commit to main.**
   - If on another branch: commit any changes there, then `git switch main`, `git pull --ff-only`, and merge that branch into main (fast-forward if possible).
   - Stage all changes (`git add -A`), check the staged diff for secrets (kubeconfig contents, tokens, keys) and stop if there are any.
   - If there is something to commit, commit it. Use the argument as the commit message if one was given (`$ARGUMENTS`); otherwise write a short message describing the change. End the message with the Co-Authored-By line from the session's attribution instructions.
   - `git push origin main`.

2. **Build, push and deploy:** run `make rollout` (timeout 10 minutes). It builds both images, pushes them to ghcr.io, pins the pushed digests into `deployment/*.yaml`, applies everything to Talos, waits for both rollouts and checks the live site.

3. **Pin the digests:** `make rollout` rewrites `image_digest.txt`, `backend/image_digest.txt` and the `deployment/*.yaml` image lines. If they changed, commit them as `Pin deployed images <short frontend digest>` (with the Co-Authored-By line) and push main.

4. **Report** in the user's language: the commit(s) pushed, the version shown live (the `Live:` line from `make rollout`), the pod status, and the URL https://xmas.apps.g01.talos.local.

If a pod is in `ImagePullBackOff`, check that both ghcr.io packages (`santa`, `santa-backend`) are public:
`gh api /users/bigg01/packages/container/<name> -q .visibility`.
