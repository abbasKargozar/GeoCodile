# Data preparation contract, version 1

This contract defines how a preparation operation describes its inputs and results independently of a plot renderer, UI, HTTP framework, or storage. It does not prescribe a single scientific normalization. Existing public HTTP responses and plot project formats remain unchanged; adoption is through explicit adapters. `modules/PreparationContract.py` contains the Python types, validators, and an adapter for the existing TAS result. Harker and Spider have not yet been migrated to this contract.

## Request

The request has `version: 1`, a nonempty `operation` identifier, ordered unique string `columns`, `rows`, `source_indices`, and an `options` object. Each row is a mapping using the original column names. `source_indices` has one unique, nonnegative, zero-based source-sheet row index per input row, in the same order. It is not an index in the filtered view. An operation receives a snapshot and must not mutate its input. A caller must invalidate results when the source snapshot is stale.

Options, required columns, units, duplicate-column policy, numerical domain, and applicable scientific reference are defined by the operation. An absent option must not silently opt into partial normalization or an unrecorded correction. Invalid table-level inputs cause an explicit error; they must not produce a misleading partial result.

## Result

The result has the same `version` and `operation`, ordered unique `components`, and one result in `rows` for every input row, even when excluded from a plot. Each row contains its zero-based `input_index` and `source_index`, display `sample`, `status` (`ok` or `omitted`), `values`, and `reasons`. Values use exactly the declared component keys and contain finite numbers or null. A successful row has no reasons; an omitted row has at least one. A null component does not by itself mean that the whole row is omitted: an operation may permit partially available data and must document how those values are used.

`notes` record routine choices and assumptions; `warnings` identify conditions requiring attention. A routine normalization is not a warning. `audit` records the operation-specific provenance needed to understand and reproduce the calculation: input column mapping, units or assumed units, formula, reference and options, and where applicable original values, denominators and row-level exclusions. Values, units, reference composition and component order must remain available when required for reproducibility. The contract does not require every operation to use the same audit fields.

The result must not contain NaN or infinity in component values. Source data and user-entered censored values must not be overwritten or silently treated as measured numbers. Presentation and export may choose a subset of the prepared values, but must not alter the computation or source-row mapping.

## Existing operations and migration

| Operation | Current preparation | Scientific rule and integration |
| --- | --- | --- |
| TAS | `modules/Classification.py`, `prepare_tas` | Selected anhydrous oxide components are closed to 100 wt.%; incomplete rows are omitted. Its current table and audit are adapted by `tas_result`; the existing endpoint still returns its original format. |
| Harker | `Script/HarkerData.js` and `modules/Harker.py` | Raw, anhydrous and index workflows differ. Partial oxide sets and incomplete samples are explicit options. Browser preview and server paths remain separate and require a future adapter and parity tests. |
| Spider | `Script/SpiderData.js` | Per-element concentration is divided by a named, dynamic or user-defined reference. Results are ratios, not compositions closed to 100. Units, conversion, standard, ordering, reference omissions and selected reference samples are operation-specific. No contract adapter is supplied yet. |

TAS currently accepts an available total-iron representation without estimating iron speciation. This differs from the complete procedure discussed in `TAS_SCIENTIFIC_REVIEW_FA.md` and is recorded in its calculation notes. The contract does not resolve that scientific limitation or make the three families numerically equivalent. Operations may apply different valid rules to zero, missing, censored and negative inputs; each must document those rules rather than inheriting another family's policy.

Chemical header recognition is separated from Harker in `modules/ChemicalIdentity.py` and `Script/ChemicalIdentity.js`. These are independent implementations, not yet a single cross-language parsing contract: the backend recognizes Unicode subscripts and additional header forms that the current browser helper does not. Spider retains its own reference-specific matching and conversion rules. No equivalence between these parsers is implied by this extraction.

## Adding an operation

Choose a stable operation identifier and document its source, units, component ordering, iron and missing-value policy, options, and excluded samples. Map its request and result to this contract without changing scientific behavior or existing external interfaces. Test source-row identity, input immutability, omitted and partially valid rows, strict finite outputs, audit provenance, and agreement with the authoritative reference. Compare client and server implementations when both exist. Increment the contract version for incompatible structural changes; version 1 validators reject other versions.
