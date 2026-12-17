"""CIPW norm following Verma et al. (2003)."""
import math


OXIDE_MASS = {"SiO2": 60.0843, "TiO2": 79.8658, "Al2O3": 101.961276,
              "Fe2O3": 159.6882, "FeO": 71.8444, "MnO": 70.937449,
              "MgO": 40.3044, "CaO": 56.0774, "Na2O": 61.97894,
              "K2O": 94.196, "P2O5": 141.944522}
TRACE_OXIDES = {"Ni": ("NiO", 74.6928, 58.6934, 1), "Co": ("CoO", 74.9326, 58.9332, 1),
                "Sr": ("SrO", 103.6194, 87.62, 1), "Ba": ("BaO", 153.3264, 137.327, 1),
                "Rb": ("Rb2O", 186.935, 85.4678, 2), "Cs": ("Cs2O", 281.8103, 132.90545, 2),
                "Li": ("Li2O", 29.8814, 6.941, 2), "Zr": ("ZrO2", 123.2228, 91.224, 1),
                "Cr": ("Cr2O3", 151.9904, 51.9961, 2), "V": ("V2O3", 149.8812, 50.9415, 2)}
ELEMENT_MASS = {"F": 18.9984032, "Cl": 35.4527, "S": 32.066}
MINOR_MASS = {"CO2": 44.0095, "SO3": 80.0642}


def calculate_cipw(sample, iron_mode="measured", ferric_fraction=None, carbon_mode="free"):
    """Calculate a norm from explicitly reported major oxides in wt.%.

    With iron_mode='total_feo' or 'total_fe2o3', ferric_fraction is the
    fraction of total iron atoms assigned to Fe3+. It is an explicit estimate.
    """
    if not isinstance(sample, dict):
        raise ValueError("Sample must be an object.")
    if iron_mode not in ("measured", "total_feo", "total_fe2o3"):
        raise ValueError("Unknown iron mode.")
    unsupported = [str(key) for key in sample if key not in (*OXIDE_MASS, "FeOT", "Fe2O3T", *TRACE_OXIDES, *ELEMENT_MASS, *MINOR_MASS)]
    if unsupported:
        raise ValueError("Unsupported components: " + ", ".join(unsupported) + ".")
    if carbon_mode not in ("free", "calcite", "cancrinite"):
        raise ValueError("Unknown carbon mode.")
    iron_columns = {"measured": ("FeO", "Fe2O3"), "total_feo": ("FeOT",),
                    "total_fe2o3": ("Fe2O3T",)}[iron_mode]
    excluded_iron = set(("FeO", "Fe2O3", "FeOT", "Fe2O3T")) - set(iron_columns)
    if any(sample.get(key) not in (None, "") for key in excluded_iron):
        raise ValueError("Ambiguous iron representation; use only the selected iron columns.")
    required = [key for key in OXIDE_MASS if key not in ("FeO", "Fe2O3")] + list(iron_columns)
    values = {}
    for key in required:
        value = sample.get(key)
        if value is None or isinstance(value, bool) or (isinstance(value, str) and not value.strip()):
            raise ValueError(f"Missing {key}.")
        try:
            value = float(value)
        except (ValueError, TypeError):
            raise ValueError(f"Invalid {key}.") from None
        if not math.isfinite(value) or not 0 <= value <= 100:
            raise ValueError(f"Invalid {key}.")
        values[key] = value
    optional = {}
    for key in (*MINOR_MASS, *ELEMENT_MASS, *TRACE_OXIDES):
        if key not in sample:
            continue
        value = sample[key]
        if value is None or isinstance(value, bool) or (isinstance(value, str) and not value.strip()):
            raise ValueError(f"Missing {key}.")
        try:
            value = float(value)
        except (ValueError, TypeError):
            raise ValueError(f"Invalid {key}.") from None
        if not math.isfinite(value) or not 0 <= value <= (100 if key in MINOR_MASS else 1000000):
            raise ValueError(f"Invalid {key}.")
        optional[key] = value
    if iron_mode == "measured":
        oxides = {key: values[key] for key in OXIDE_MASS}
        iron_note = "Reported FeO and Fe2O3 retained."
    else:
        if isinstance(ferric_fraction, bool):
            raise ValueError("Ferric fraction must be between 0 and 1.")
        try:
            fraction = float(ferric_fraction)
        except (TypeError, ValueError):
            raise ValueError("Ferric fraction must be between 0 and 1.") from None
        if not math.isfinite(fraction) or not 0 <= fraction <= 1:
            raise ValueError("Ferric fraction must be between 0 and 1.")
        iron_atoms = (values["FeOT"] / OXIDE_MASS["FeO"] if iron_mode == "total_feo"
                      else 2 * values["Fe2O3T"] / OXIDE_MASS["Fe2O3"])
        oxides = {key: values[key] for key in OXIDE_MASS if key not in ("FeO", "Fe2O3")}
        oxides["FeO"] = iron_atoms * (1 - fraction) * OXIDE_MASS["FeO"]
        oxides["Fe2O3"] = iron_atoms * fraction * OXIDE_MASS["Fe2O3"] / 2
        iron_note = f"Estimated Fe3+/total iron atom fraction: {fraction}."
    total = sum(oxides.values())
    if not math.isfinite(total) or total <= 0:
        raise ValueError("Oxide total must be finite and positive.")
    adjusted = {key: 100 * oxides[key] / total for key in OXIDE_MASS}
    additions = {key: optional.get(key, 0) for key in MINOR_MASS}
    additions.update({key: optional.get(key, 0) / 10000 for key in ELEMENT_MASS})
    for element, (oxide, mass, atomic_mass, atoms) in TRACE_OXIDES.items():
        additions[oxide] = optional.get(element, 0) * mass / (atoms * atomic_mass * 10000)
    factor = 100 / (100 + sum(additions.values()))
    adjusted = {key: value * factor for key, value in adjusted.items()}
    additions = {key: value * factor for key, value in additions.items()}
    mol = {key: adjusted[key] / mass for key, mass in OXIDE_MASS.items()}
    masses = {key: mass for _, (key, mass, _, _) in TRACE_OXIDES.items()}
    masses.update(MINOR_MASS)
    masses.update(ELEMENT_MASS)
    mol.update({key: value / masses[key] for key, value in additions.items()})
    def combine(names, default_mass):
        count = sum(mol[name] for name in names)
        mass = sum(mol[name] * (OXIDE_MASS.get(name) or masses[name]) for name in names)
        return count, mass / count if count else default_mass
    iron_moles, iron_mass = combine(("FeO", "MnO", "NiO", "CoO"), OXIDE_MASS["FeO"])
    calcium_moles, calcium_mass = combine(("CaO", "BaO", "SrO"), OXIDE_MASS["CaO"])
    potassium_moles, potassium_mass = combine(("K2O", "Rb2O", "Cs2O"), OXIDE_MASS["K2O"])
    sodium_moles, sodium_mass = combine(("Na2O", "Li2O"), OXIDE_MASS["Na2O"])
    chromium_moles, chromium_mass = combine(("Cr2O3", "V2O3"), masses["Cr2O3"])
    fe, ferric, mg, ca, al, na, pot, ti, phosphorus = (iron_moles, mol["Fe2O3"], mol["MgO"],
        calcium_moles, mol["Al2O3"], sodium_moles, potassium_moles, mol["TiO2"], mol["P2O5"])
    zircon = mol["ZrO2"]
    apatite = min(phosphorus, ca * 3 / 10)
    ca -= apatite * 10 / 3
    free_p = phosphorus - apatite
    fluorapatite = min(apatite, mol["F"] * 1.5)
    fluorine = mol["F"] - fluorapatite * 2 / 3
    fluorite = min(ca, fluorine / 2)
    ca -= fluorite
    fluorine -= 2 * fluorite
    halite = min(2 * na, mol["Cl"])
    na -= halite / 2
    chlorine = mol["Cl"] - halite
    thenardite = min(na, mol["SO3"])
    na -= thenardite
    sulfate = mol["SO3"] - thenardite
    pyrite = min(fe, mol["S"] / 2)
    fe -= pyrite
    sulfur = mol["S"] - 2 * pyrite
    calcite = min(ca, mol["CO2"]) if carbon_mode == "calcite" else 0
    sodium_carbonate = min(na, mol["CO2"]) if carbon_mode == "cancrinite" else 0
    ca -= calcite
    na -= sodium_carbonate
    carbon = mol["CO2"] - calcite - sodium_carbonate
    chromite = min(fe, chromium_moles)
    fe -= chromite
    chromium = chromium_moles - chromite
    ilmenite = min(fe, ti)
    fe -= ilmenite
    ti -= ilmenite
    orthoclase = min(pot, al)
    pot -= orthoclase
    al -= orthoclase
    potassium_metasilicate = pot
    albite = min(na, al)
    na -= albite
    al -= albite
    acmite = min(na, ferric)
    na -= acmite
    ferric -= acmite
    sodium_metasilicate = na
    anorthite = min(ca, al)
    ca -= anorthite
    al -= anorthite
    corundum = al
    titanite = min(ca, ti)
    ca -= titanite
    ti -= titanite
    rutile = ti
    magnetite = min(fe, ferric)
    fe -= magnetite
    ferric -= magnetite
    hematite = ferric
    mafic = fe + mg
    fe_fraction = fe / mafic if mafic else 0
    diopside = min(ca, mafic)
    ca -= diopside
    mafic -= diopside
    wollastonite = ca
    hypersthene = mafic
    silica_required = (zircon + 6 * orthoclase + potassium_metasilicate + 6 * albite + 4 * acmite
                       + sodium_metasilicate + 2 * anorthite + titanite + 2 * diopside
                       + wollastonite + hypersthene)
    deficit = max(0.0, silica_required - mol["SiO2"])
    quartz = max(0.0, mol["SiO2"] - silica_required)
    olivine = min(deficit, hypersthene / 2)
    hypersthene -= 2 * olivine
    deficit -= olivine
    perovskite = min(deficit, titanite)
    titanite -= perovskite
    deficit -= perovskite
    nepheline = min(deficit / 4, albite)
    albite -= nepheline
    deficit -= 4 * nepheline
    leucite = min(deficit / 2, orthoclase)
    orthoclase -= leucite
    deficit -= 2 * leucite
    dicalcium_silicate = min(deficit, wollastonite / 2)
    wollastonite -= 2 * dicalcium_silicate
    deficit -= dicalcium_silicate
    change = min(deficit, diopside)
    dicalcium_silicate += change / 2
    olivine += change / 2
    diopside -= change
    deficit -= change
    kaliophilite = min(deficit / 2, leucite)
    leucite -= kaliophilite
    deficit -= 2 * kaliophilite
    deficit = max(0.0, deficit)
    silica, alumina = OXIDE_MASS["SiO2"], OXIDE_MASS["Al2O3"]
    calcium, sodium, potassium = calcium_mass, sodium_mass, potassium_mass
    minerals = {
        "Qz": quartz * silica, "Or": orthoclase * (potassium + alumina + 6 * silica),
        "Ab": albite * (sodium + alumina + 6 * silica), "An": anorthite * (calcium + alumina + 2 * silica),
        "Ne": nepheline * (sodium + alumina + 2 * silica), "Lc": leucite * (potassium + alumina + 4 * silica),
        "Kp": kaliophilite * (potassium + alumina + 2 * silica),
        "Ks": potassium_metasilicate * (potassium + silica), "Ns": sodium_metasilicate * (sodium + silica),
        "Ac": acmite * (sodium + OXIDE_MASS["Fe2O3"] + 4 * silica), "C": corundum * alumina,
        "Tn": titanite * (calcium + OXIDE_MASS["TiO2"] + silica), "Ru": rutile * OXIDE_MASS["TiO2"],
        "Pf": perovskite * (calcium + OXIDE_MASS["TiO2"]), "Mt": magnetite * (iron_mass + OXIDE_MASS["Fe2O3"]),
        "Hm": hematite * OXIDE_MASS["Fe2O3"], "Il": ilmenite * (iron_mass + OXIDE_MASS["TiO2"]),
        "Ap": (apatite - fluorapatite) * (10 * calcium / 3 + OXIDE_MASS["P2O5"]) + fluorapatite * (10 * calcium / 3 + OXIDE_MASS["P2O5"] + (2 * ELEMENT_MASS["F"] - 15.9994) / 3), "Wo": wollastonite * (calcium + silica),
        "Cs": dicalcium_silicate * (2 * calcium + silica),
        "Di-Fe": diopside * fe_fraction * (calcium + iron_mass + 2 * silica),
        "Di-Mg": diopside * (1 - fe_fraction) * (calcium + OXIDE_MASS["MgO"] + 2 * silica),
        "Hy-Fe": hypersthene * fe_fraction * (iron_mass + silica),
        "Hy-Mg": hypersthene * (1 - fe_fraction) * (OXIDE_MASS["MgO"] + silica),
        "Ol-Fe": olivine * fe_fraction * (2 * iron_mass + silica),
        "Ol-Mg": olivine * (1 - fe_fraction) * (2 * OXIDE_MASS["MgO"] + silica),
        "Zrn": zircon * (masses["ZrO2"] + silica), "Fl": fluorite * (calcium - 15.9994 + 2 * ELEMENT_MASS["F"]),
        "Hl": halite * ((sodium - 15.9994) / 2 + ELEMENT_MASS["Cl"]),
        "Th": thenardite * (sodium + masses["SO3"]), "Py": pyrite * (iron_mass - 15.9994 + 2 * ELEMENT_MASS["S"]),
        "Cal": calcite * (calcium + masses["CO2"]), "Nc": sodium_carbonate * (sodium + masses["CO2"]),
        "Chr": chromite * (iron_mass + chromium_mass),
    }
    free_oxide = free_p * OXIDE_MASS["P2O5"]
    silica_deficit = deficit * silica
    free_components = {"P2O5": free_oxide, "F": fluorine * masses["F"], "Cl": chlorine * masses["Cl"],
                       "SO3": sulfate * masses["SO3"], "S": sulfur * masses["S"],
                       "CO2": carbon * masses["CO2"], "Cr2O3_V2O3": chromium * chromium_mass}
    free_oxygen = (fluorapatite / 3 + fluorite + halite / 2 + pyrite) * 15.9994
    balance = sum(minerals.values()) + sum(free_components.values()) + free_oxygen - silica_deficit
    return {"method": "Verma et al. (2003), unrounded" + (", major and selected minor components" if optional else ", major oxides only"),
            "input_wt_percent": values, "input_minor": optional, "carbon_mode": carbon_mode, "iron_method": iron_note, "oxide_total_after_iron": total,
            "adjusted_wt_percent": {**adjusted, **additions}, "minerals_wt_percent": minerals,
            "free_p2o5_wt_percent": free_oxide, "silica_deficit_wt_percent": silica_deficit,
            "free_components_wt_percent": free_components, "free_oxygen_wt_percent": free_oxygen,
            "mass_balance_wt_percent": balance, "mass_balance_error": balance - 100,
            "di": sum(minerals[key] for key in ("Qz", "Or", "Ab", "Ne", "Lc", "Kp")),
            "warnings": (["Residual silica deficiency; interpret norm with caution."] if silica_deficit > 1e-9 else [])
                        + (["Unallocated components remain: " + ", ".join(key for key, value in free_components.items() if value > 1e-9) + "."] if any(value > 1e-9 for value in free_components.values()) else [])
                        + (["Unspecified minor and trace components were omitted, not measured as zero."] if optional and len(optional) < len(MINOR_MASS) + len(ELEMENT_MASS) + len(TRACE_OXIDES) else [])}
