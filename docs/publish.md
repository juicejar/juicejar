# Put JuiceJar online

For the owner of the project, once. If you use Claude Code, open this folder in it and say: "Follow docs/publish.md with me."

1. **Check that it works.** Run `npm test` and `npm start`.
2. **Make the repository.** It has to be public, so ask the owner before this step.

   ```
   git init -b main
   git add .
   git commit -m "JuiceJar 0.1.0"
   gh repo create juicejar/juicejar --public --source . --push
   ```

   Without the `gh` tool: make an empty public repository called `juicejar` in the `juicejar` organization on github.com, then follow the "push an existing repository" steps it shows.

3. **Turn on the website.** On GitHub, open Settings, then Pages, and set Source to **GitHub Actions**. The first run in the Actions tab fails until you have done this, so open it and press **Re-run all jobs**. The website appears at `https://juicejar.github.io/juicejar/`.

   With `gh` you can do the same from the terminal: `gh api -X POST repos/juicejar/juicejar/pages -f build_type=workflow`, then `gh run rerun --failed` with the number of the failed run.
4. **Make it easy to find.** On the repository's front page, press the gear next to About. Add the website link, a one-line description and topics such as `gamedev`, `game-juice`, `threejs`, `canvas` and `vibe-coding`.
5. **Invite people.** Open one issue for each effect in `docs/wanted.md` that you'd like to see first, and give it the label `good first issue`.

When somebody sends their first pull request, GitHub waits for you to press **Approve and run** before the tests start. Read the file first.
