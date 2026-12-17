# Versioned plot workspace format

This document specifies the `plots` value inside a `GeoCodile.Clutch` project. Its version is independent of the outer Clutch version and of the scientific method used by a diagram. `Script/PlotProjectFormat.js` defines and validates the common version 1 envelope. The application writes and restores Harker, Spider and Classification tabs in this envelope.

## Envelope

```json
{
  "version": 1,
  "active": "plot-1",
  "items": [
    {
      "id": "plot-1",
      "family": "spider",
      "action": "spider:ree-boynton-1984",
      "title": "REE Boynton (1984) — Rocks",
      "source": {"dataset": 0, "name": "Rocks"},
      "state": {"version": 1, "data": {"unit": "ppm"}},
      "view": {"zoom": 1}
    }
  ]
}
```

- `version` is the positive integer version of the workspace envelope; this contract accepts exactly `1`. It is not the outer Clutch version or a family-state version.
- `items` is the complete ordered list of saved plot tabs. An empty list is valid. `id` is a non-empty unique string stable for the lifetime of the saved plot. It is an opaque identifier, not a tab index, title, or dataset identifier.
- `active` is either the ID of the selected plot or `null`. A selected plot does not imply that the Plot workspace was visible when saved; visibility belongs to the surrounding project UI.
- Restoring a version 1 envelope appends its tabs in saved order and activates the referenced tab only after all families have restored. If `active` is `null`, the existing selection is retained, or no tab is selected in an empty workspace. IDs are retained when available and remapped on collision when importing into an existing workspace.
- `family` is a stable implementation identifier such as `harker`, `spider`, or `classification`. `action` is the stable diagram identifier used by that family. `title` is display text and must not determine behavior.
- `source.dataset` is a zero-based index into the same saved project's `datasets` array, or `null` if the plot's source is missing. `source.name` is a display label only. The importer must resolve the index against the imported project's own datasets, not existing workspace indices or a matching sheet name. A null source must remain unavailable for recalculation; it must not silently bind to the active sheet.
- `state.version` is a positive integer version of that family's state format. `state.data` is a JSON object containing the reproducible diagram definition, scientific choices, and editable settings. Each family owns its state schema and migration independently. Common validation does not assert that a family, action, or state version is implemented or scientifically valid.
- `view` is a JSON object for presentation state such as zoom, viewport, and legend placement. A family defines its supported keys. Restoring view settings must not change the scientific definition.
- The envelope and all nested values must be JSON-compatible: no functions, undefined values, non-finite numbers, sparse arrays, or cycles. Additional JSON properties are reserved for compatible extensions and must not be silently discarded by a future load-and-save path.

## Family state requirements

The family adapters have different implementation states:

- **Harker:** version 1 wraps its existing serialized item in `state.data.legacy`. The existing controls, image and payload are preserved; replacing that legacy representation with a fully versioned scientific definition is future work.
- **Spider:** version 1 saves normalization standard, selected reference samples or user-entered values with units, element selection, unit, appearance and highlight ranges. Zoom and selected pointer tool are saved in `view`. Reference row indices are checked against the source. The result and SVG are recalculated from the bound source; an inactive or missing source is never replaced by the current sheet.
- **Classification:** version 1 stores the diagram action, source, optional diagram title, and sample/legend style settings. Older version 1 states without sample styles restore with default settings. On activation TAS recalculates from its bound source; the normalized table, result and SVG are not authoritative saved data.

Derived images, SVG, normalized rows, result tables, errors, logs, transient selections, pending requests, and callbacks are not authoritative state for Spider. The legacy Harker wrapper still includes its historical image and payload. A future cache must be optional and separately versioned and validated against both the relevant data and the complete calculation definition. Otherwise redraw from the source. Missing inputs or an unavailable source must be reported rather than substituted. Never execute scripts or trust a stored SVG as executable content when restoring a project.

## Compatibility and migration policy

The existing unversioned `{active: number, items: [...]}` shape is a legacy Harker collection; it is not a version 1 envelope. The loader continues to use the legacy Harker importer for that shape. New saves wrap the resulting Harker items in the versioned envelope. A full legacy migration with diagnostics and selection mapping remains future work.

Unknown envelope versions, families, Spider or Classification actions, and their state versions are rejected before sheets are added. Unrecognized envelope or family-state fields are rejected where they could otherwise be discarded. Invalid indices, duplicate IDs, malformed JSON, and dangling active IDs are rejected. Full validation of individual Harker legacy fields and migration of older shapes remain future work.

`PlotProjectFormat.validate(envelope, {datasetCount})` validates the envelope and optionally checks source index bounds. It returns the original object on success and throws on invalid input. `PlotWorkspace` adds family-specific validation and invokes the persistence adapters.
