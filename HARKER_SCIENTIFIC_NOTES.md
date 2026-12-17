# Major-oxide variation diagrams: scientific notes

## Reference and scope

Rollinson, H. and Pease, V. (2021), *Using Geochemical Data to Understand Geological Processes*, 2nd ed., Cambridge University Press, section 3.3, pp. 67–73, DOI 10.1017/9781108777834. The copy in `Chapter02/Using-Geochemical-Data.pdf` contains the discussion on PDF pages 79–85, including the Kīlauea Iki analyses in Table 3.6 (PDF page 80).

The book identifies oxide-versus-SiO2 plots as Harker diagrams. It describes other oxide x-axes as bivariate variation plots and specifically discusses MgO for mafic and ultramafic suites and Al2O3 for clay-bearing sediments. TiO2 and CaO are offered as selectable axes for general bivariate exploration; this is not an assertion that they identify a particular process or that TiO2 is immobile in all settings. No reference has been established here for naming the MgO preset a Fenner diagram.

The additional sources provide axis-specific examples, not universal templates or evidence that an arbitrary dataset follows their interpretations:

- **SiO2:** Harker (1909), *The Natural History of Igneous Rocks*, p. 118, describes silica on the horizontal axis and other constituents on the vertical axis. Al-Mishwat and Dawod (2021), Figure 5, DOI 10.4236/ijg.2021.128038, show oxide-versus-SiO2 diagrams for Ghab basalts.
- **MgO:** Nigussie, Ayalew and Yirgu (2023), Figure 5, DOI 10.2343/geochemj.GJ23009, plot major oxides against MgO for Butajira-Kibet basalts. These are examples, not general decision boundaries.
- **Al2O3:** Al-Mishwat and Dawod (2021), Figure 10b, plot CaO against Al2O3 for Ghab xenoliths. Other selected y-axes are general exploratory plots, not necessarily reproduced from that figure.
- **TiO2:** Moberly et al. (2006), *Proceedings of the Ocean Drilling Program, Scientific Results*, vol. 203, Figure F7 (PDF page 18), show Al2O3, CaO, FeO and MgO against TiO2 for MORB glasses.
- **CaO:** Pierru et al. (2022), *Science Advances* 8, eabo1036, DOI 10.1126/sciadv.abo1036, supplementary Figure S-8D (supplement PDF page 10), plot Al2O3 against CaO (both wt.%) for experimental melts and mafic-ultramafic lavas. The preset is a general exploratory bivariate plot; other y-axes are not necessarily represented in that figure. The supplementary text (PDF page 2) also discusses CaO mobility during alteration and metamorphism, which should be considered when interpreting trends.
- Cortés (2009), *Mathematical Geosciences* 41, 817–828, DOI 10.1007/s11004-009-9222-8, discusses a geological defense of variation diagrams in a debate about compositional data. It does not eliminate the need to assess closure or competing interpretations.

The provided Fenner (1929), *The Crystallization of Basalts*, is a scanned article without searchable text in the supplied copy. Its first page was inspected, but its figures and terminology have not yet been systematically verified. It is not used as an axis-specific reference.

These plots display relationships, not classifications or unique geological interpretations. Closure, alteration, mixing, and other processes can affect trends. The reference describes both geological uses and concerns about compositional correlations. The researcher must assess whether the samples, units, analytical quality and chosen comparison are appropriate.

## Data and calculation

The five implemented menu entries select an x-axis; the user selects one or more major-oxide y-axes. Raw mode plots valid input values directly. Units are assumed to be wt.% if absent from column names. Missing, nonnumeric, negative and nonfinite values are excluded per panel. Sheet filters also limit the rows sent for plotting.

The optional anhydrous mode rescales the selected major-oxide components to 100 using `100 × oxide / sum(components)`. This is a declared processing choice, not a claim that the source prescribes normalization for every variation diagram. Volatiles and unrecognized components are not included; the calculation neither determines volatile content nor converts FeO and Fe2O3 between oxidation states. Total-iron columns cannot be combined with another iron representation. Missing oxide columns and incomplete rows require separate explicit opt-ins; partial totals must not be treated as complete compositions. The report records the selected components, inputs, denominator, outputs and exclusions.

The browser preview and server use separate implementations. Tests use the first published analysis in Rollinson and Pease Table 3.6 to check raw values and the stated scaling arithmetic; that table is a test dataset, not an independent published normalized result. Numerical tests do not by themselves validate a geological interpretation.

The differentiation indices have a separate source review in `DIFFERENTIATION_SCIENTIFIC_NOTES.md`.

## Trace-element variation diagrams

The default Y axes follow the inspected figures, intersected with available input columns:

- Zr: SiO2, TiO2, Al2O3, MgO, CaO, Na2O, K2O, Sc, Y, Nb; Melluso et al. (2001), Figure 4; Madagascar tholeiitic and transitional lavas and rhyodacites.
- Th: Ba, Nb, Rb, Y, Sr, La, Zr, V; Ekici (2016), Figure 6, DOI 10.1080/09853111.2015.1121796; Kepez basalt, andesite and dacite.
- Nb: Ba, Rb, Zr, Th, La, Sm, Gd, Yb; Hastie et al. (2016), Figure 2; Curaçao basaltic lavas and picrites.
- Y: Cr; Vannay and Spring (1993), Figure 4, DOI 10.1144/GSL.SP.1993.074.01.17; Tethyan Himalayan continental basalts and microgabbro.
- Cr: Ce; Girum et al. (2023), Figure 9a; Kesem alkali and Megezez transitional basalts.
- Ni: Cr; Strong and Jamieson, DSDP Leg 37, Figure 5; oceanic basalts.

Smithies et al. (2004), Figure 5, plots Yb against La, not La against Yb: the earlier reference was reversed, and the unsupported Yb X-axis menu has been withdrawn. Users may choose other Y columns for exploratory plots; these are not claimed to reproduce the referenced figures. Rock descriptions identify the published samples, not a restriction or a classification of the user's samples. Reference fields, trend lines and original scales are not reproduced.

Trace diagrams plot reported concentrations without normalization or automatic unit conversion. Element columns must be ppm or equivalent mass units (µg/g, ug/g, mg/kg, g/t); unlabeled element columns are assumed ppm. Oxide columns must be wt.%, assumed if unlabeled. Missing, censored, negative, and nonfinite values are excluded per panel. A plotted trend does not uniquely establish fractionation, and element incompatibility and mobility depend on mineral assemblage, melt composition and alteration conditions. The trace mode uses the browser renderer for preview and the server renderer for export.
