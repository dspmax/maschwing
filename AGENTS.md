# Start here

Current priority from Serge is the device-hosted remote viewer and library. Finish real project and preset workflows, measure browsing on a populated card and validate both displays before adding side projects. Sampling, looping and sequencing stay on Maschine. Move integration is parked. Treat new creative ideas as backlog unless Serge explicitly changes priorities.

Maschwing is an independent browser companion for Maschine+. This repository is the complete public starting point. No home lab, SSH credentials or physical instrument are required for offline work.

1. Read README.md, CONTRIBUTING.md and [the simulator brief](SIMULATOR.md). Check open issues before duplicating work.
2. Open web/index.html directly for synthetic data. Keep web/app.js transport-independent. Use web/demo.js for offline fixtures. Run the tests below before and after changes.
3. The standard Windows bridge in maschwing.py and the experimental device service in device/ have different capabilities. Do not expose the bridge or forward its privileged operations on a LAN. The device service has list, file and end actions. Only --mirror includes a fixed screenshot reader. Never accept a tool name, arguments, destination or command from a browser. Beat sketch stays offline. Keep it out of the device bundle until a new native pattern can be safely created, verified and reopened with the user's project. Keep the allowlist, mount checks, time limits, private-device isolation, path validation and read-only defaults intact.
4. Work offline by default. Do not deploy, access hardware, publish releases, run incoming binaries or change device settings as part of a routine build. Hardware tests need a designated owner, a saved project and a separate test plan. Read the instrument's /AGENTS.md first on an authorized device session.
5. Keep source provenance clear. Use original code and synthetic music. No vendor firmware, exported scripts, screenshots of user data, device images, keys, session links or private logs in commits. Link upstream documentation. Review the specific license before importing dependencies or examples.
6. Keep experimental work separate. Report simulated results and hardware evidence separately. Never describe a browser mockup as the real Maschine engine.

## Offline checks

Run `python -I -B tools/dev.py check` and `python -I -B tools/dev.py build` for the full preflight. Read [EXTENDING.md](EXTENDING.md) for the view contract. Add public source files to tools/source-files.txt by exact path. Keep credentials, user content, generated builds and private test data out of the manifest. No outside code submissions until licensing is resolved.

Individual checks follow.

```sh
python -I -B maschwing.py --self-test
python -I -B tools/check_catalog.py
python -I -B device/test_web.py
python -I -B device/launch.py --check
python -I -B device/launch.py --check --mirror
node tools/check_ui.cjs
node tools/test_demo.cjs
```

Use Python 3.11+ and Node 20+. Linux CI exercises file descriptors and symlink rejection. The Windows run skips that case.

## Wi-Fi extension boundaries

Work at the narrowest layer. For library views use the list and file adapter in web/app.js. For an import or export format prefer pure functions beside web/projects.js. A folder adapter returns a named root, relative path components and size for each allowed item. Read the requested bytes on demand. Preserve original paths, report conflicts and place adapter tests in tools/test_demo.cjs. Do not send computer file contents to the service. Keep comparison or packaging code independent of a concrete transport. Never evaluate scripts from a selected folder.

For a synthetic end-to-end check, run `python -I -B tools/preview.py`, open its loopback link, search for Fixture.mxprj, choose Inspect project folder and verify that Review files lists both the mock project and Samples/Fixture.wav. The fixture is synthetic and cannot be opened in Maschine. End the session after the test.
