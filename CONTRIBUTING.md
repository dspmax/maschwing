# Working on Maschwing

**License pending.** Please send ideas, reproduction steps and test results through issues. Hold external code submissions until licensing is settled. Never post real music, session URLs or credentials.

For a local experiment, read [Extending Maschwing](EXTENDING.md). Try the sample library filter and the synthetic device fixture. If a filter would help your workflow, describe the match you want and give two invented filenames it should include and exclude.

## Where does my idea go?

- **Musicians and testers** can start with a [hardware report](https://github.com/dspmax/maschwing/issues/new?template=hardware.md). A two-minute test with a short original WAV is useful. No coding required.
- **Core changes** belong here when they improve the shared browser, SSH session, transfer checks or connection to Maschine. Look for an existing issue first. Describe the workflow in one sentence and leave a comment before tackling a large change so others can coordinate.
- **Plug-ins and scripts** stay in their author's repository. Use the [catalog](catalog/README.md) to link a specific release, document compatibility and collect independent reports. Propose a shared interface in an issue if multiple extensions need the same capability.

## Before review

Keep each pull request focused on one user-visible change. Link the issue, explain failure behavior and include a regression test. Use synthetic examples and remove local addresses, credentials, session URLs, logs, song names and proprietary content. Never supply NI firmware, exports, paid samples or plug-in binaries.

Run from the repository root with Python 3.11+ and Node.js 20+.

```sh
python -I -B tools/dev.py check
python -I -B tools/dev.py build
```

Tests run without hardware. Mark hardware results separately. On a spare card, record the build, NativeOS version, browser, steps, expected and actual results. For file operations, compare the source and copy, exercise duplicate names and simulate interruption offline. For Live View, try switching pages, hiding the browser tab and turning MCP off. Report any glitches or stuck controls.

## Review and releases

A maintainer reviews changes before merging. Green automated checks alone do not establish hardware compatibility. For changes involving writes, playback or new permissions, document the scope and recovery path and obtain a separate hardware test before recommending a release. Never test on someone's only copy of a project.

Keep SD reads as the default. Scope new commands narrowly. No general shell, arbitrary RPC forwarding, automatic retries of writes or silent installations. A failed connection must leave a clear way back to the instrument.

If a release causes data loss, crashes or unexpected network access, flag the affected version, suspend its recommendation and link the last tested version if one exists. Re-test the corrected release before restoring that recommendation. Use private reporting for sensitive findings if available. Otherwise ask for a private contact without posting details.
