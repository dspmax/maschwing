# Extending Maschwing

The first extension point is a **library view**. A view is a small JSON file that helps a musician find sounds in a folder, search, favorites or recent items. It gets no access to a file's bytes or to an instrument command. The same filter runs in the offline demo and the instrument-hosted browser.

The project is experimental and the code license is pending. Please use public issues for workflow ideas and test reports. Hold code and sample submissions until licensing is settled.

## Try it in two minutes

1. Extract the repository ZIP. Open `web/index.html` in a browser. Start in Night Drive.
2. Choose **Views → Import view** and open [liquid-drums.json](examples/views/liquid-drums.json). Pick **Liquid drums**. The example matches Nightfall Break, Low Kick, Glass Snare, Liquid Break and Velvet Kick in this folder. Try the same view on search results.
3. Choose a sound and press Play. Check two sounds and choose **Review**. Clear the view using the × beside its name. The transfer list survives a filter change.
4. Save a view with the download icon beside its name. The JSON file contains only the view definition. Terms written into that definition are visible to anyone you share it with. Imported views last for the tab.

## Make a view in the browser

From **All files**, choose **Views > New view**. In the Night Drive demo, name it **Break crate**, choose **Audio**, and enter `break, kick`. Look for four matches, then choose **Use in this tab**. Open **Views** again and use the download arrow beside Break crate. Open a fresh demo, import the JSON file and check that it finds the same four sounds.

The preview checks only the current list. Repeated names can belong to different recordings. The JSON includes your view name, a generated identifier and the rules you entered. It contains no matched paths or audio. Read the rules before sharing them.

## Make your own

Edit a copy of the example, or generate one from the repository root. Use Python 3.11+ and Node 20+. On systems where Python is named `python3`, substitute that name in all examples.

```sh
python -I -B tools/dev.py new-view deep-cuts
python -I -B tools/dev.py check-view work/deep-cuts.json
```

The generator uses exclusive creation. Change the file's name filter to `["kick"]`. Run the check again and expect two matches in the small test set. The demo has a separate, larger collection. Import your file through **Views**. Use a fresh ID or remove the previous copy in the dialog before reimporting it. The work folder is excluded from source packages.

### View format v1

```json
{
  "version": 1,
  "id": "small-kicks",
  "name": "Small kicks",
  "kinds": ["Audio"],
  "extensions": ["wav", "aif", "aiff"],
  "contains": ["kick", "bd_"],
  "maxBytes": 1048576
}
```

Remove any leading or trailing spaces from search terms before importing. All provided rules must match. Within one list any value can match.

| Field | Meaning |
| --- | --- |
| version, id, name | Required. Use 1, a unique lowercase slug up to 40 characters and a label up to 48 characters. |
| kinds | Any of Audio, Project, Preset or MIDI. |
| extensions | Lowercase suffixes without a leading dot. |
| contains | Literal filename fragments, case-insensitive. No pattern or regular expression evaluation. |
| minBytes, maxBytes | Inclusive nonnegative integer limits. |
| repeatedName | When true, show files whose normalized names recur in the filtered list. Contents may differ. |

Include at least one filter. Lists take 1 to 24 unique values. Files are limited to 8 KiB. Up to 16 imported views can coexist with the four built-ins. Unknown fields are rejected. Folders stay available for navigation when the type filter permits them. A view works on the current result set and respects any partial-scan warning. It does not initiate a search.

## Where a change belongs

| Task | Start here | Check |
| --- | --- | --- |
| New filter behavior | [web/views.js](web/views.js) | [tools/test_views.cjs](tools/test_views.cjs) |
| Export, project comparison or ZIP handling | [web/projects.js](web/projects.js) and [web/library.js](web/library.js) | [tools/test_demo.cjs](tools/test_demo.cjs) |
| Audio preview or display snapshots | [web/player.js](web/player.js) or [web/mirror.js](web/mirror.js) | Demo first, then the synthetic preview |
| Transport behavior | [web/app.js](web/app.js) and [device/server.py](device/server.py) | [device/test_web.py](device/test_web.py) |
| Separate plug-in or Lua project | [Catalog proposal](catalog/README.md) | [tools/check_catalog.py](tools/check_catalog.py) |

Only reviewed core source belongs in the static bundle. Do not evaluate third-party JavaScript or read instructions from project files. For another view field, update validation, matching, descriptive text and tests together. For a new first-party script, update the script list in web/index.html, both bundle lists in device/launch.py, the static routes in device/server.py and tools/source-files.txt. The standalone HTML packer expects lowercase filenames. Keep the service endpoints fixed. File changes, executable delivery and hardware control require separate design and review.

## Reproduce a change

```sh
python -I -B tools/dev.py check
python -I -B tools/dev.py build
python -I -B tools/dev.py preview
```

**Check** uses local Python and Node. Linux exercises directory descriptors and symlink rejection. **Build** creates a portable demo and an explicit source ZIP in build/. The source list is reviewed text only. No installed package, hardware, network download or Git checkout is required for those commands.

**Preview** runs a 15-minute, loopback-only server using the real HTTP handler and a synthetic library. Open the printed URL. Search for Fixture.mxprj and inspect its folder. Check that both the mock project and nested sample appear. The mock project cannot be opened in Maschine. Try the mirror for synthetic test bars, then End session. The preview cannot establish that hardware, sound continuity or iOS works.

## Before sharing anything

Use original synthetic fixtures. Never attach a private session link, key, password, network address, user library, vendor export or personal log. Before pushing, review `git status` and the staged diff locally. In a Git checkout, `python -I -B tools/dev.py check` compares tracked paths against the source manifest. List and stage each intentional new public file individually. Never use a blanket add from a studio workspace. Run the local check before publishing because CI only runs after a push. The local scanner flags common patterns and cannot establish that a change is safe to publish. Report the browser, steps, expected result and observed result. Label physical device results separately.
