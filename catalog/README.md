# Community catalog

**No published listings yet.** Share a [proposal](https://github.com/dspmax/maschwing/issues/new?template=extension.md) for a Maschine+ instrument, effect, Lua script or companion tool. Keep the source and releases with the author. The directory contains metadata only.

## How a listing earns its status

1. **Proposed** means an issue exists. Search for the upstream project first and add to its thread.
2. **Experimental** means a maintainer checked the source link, release, license, permissions, installation and removal notes. Authors can describe their own tests.
3. **Community tested** requires a second person to reproduce the workflow on hardware. Link their public test report for each listed NativeOS version. A maintainer checks the report and its independence. This describes a specific release and firmware combination. It is no security certification.
4. **Paused** marks a known problem. Include the reason and link its issue. A replacement starts as experimental until retested.

For a listing, copy [the fictional example](example.json) into `catalog/entries/<id>.json`, replace the placeholders and run `python -I -B tools/check_catalog.py`. Keep one entry per project. Point to an HTTPS release page with a fixed version. Include exact paths, restart needs, what is written and how to revert. Add reports as objects with `firmware` and `url` fields. A maintainer must verify the linked evidence before changing status.

The validator checks structure, duplicate IDs, links and coverage. Reviewers still inspect the links, test claims and risks. Maschwing does not fetch or execute catalog code.
