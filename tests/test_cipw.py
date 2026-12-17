import unittest
import asyncio
from unittest.mock import patch

from modules.CIPW import OXIDE_MASS, calculate_cipw
from modules.CIPW_Hutchison import calculate_hutchison


CASES = (
    ("ARLe0019", (44.41187473, 3.347470055, 13.4740933, 4.51526265, 9.008427591, .178952802, 8.789740554, 11.47403258, 2.94745791, 1.200036435, .652651394),
     {"Qz": 0, "Or": 7.09176582, "Ab": 14.40303563, "Ne": 5.708446228, "An": 19.99017913, "Ap": 1.512118478}),
    ("ACDC0071", (69.46903293, .72248597, 19.8783987, 2.062818629, 3.100863275, .060207164, 1.575420796, 1.284419502, .993418209, .772658607, .080276219),
     {"Qz": 54.53459921, "Or": 4.566122944, "Ab": 8.405987935, "An": 5.847708449, "Ap": .185990798}),
    ("Akal0009", (48.43158837, 1.348270873, 17.46382351, 3.624620367, 3.482701366, .138011979, 3.057496153, 9.936862498, 1.942784014, 10.04302556, .530815304),
     {"Qz": 0, "Or": 8.947084756, "Ab": 0, "Ne": 8.905639012, "An": 9.268397866, "Lc": 39.52268728, "Ap": 1.229838221}),
)


class CIPWTests(unittest.TestCase):
    def test_hutchison_gcdkit_major_oxide_reference(self):
        expected = (
            {"Or": 7.0918717353, "Ab": 14.4105370031, "An": 19.9904696727,
             "Ne": 5.7044342922, "Di-Mg": 20.1081515400, "Di-Fe": 6.0971294895,
             "Ol-Mg": 8.8118808191, "Ol-Fe": 3.3778868038, "Ap": 1.5458876111},
            {"Qz": 54.5418447837, "C": 15.2646591723, "Or": 4.5661911390,
             "Ab": 8.4060279475, "An": 5.8478114184, "Hy-Mg": 3.9245761361,
             "Hy-Fe": 2.9087623083, "Ap": .1901444072},
            {"Or": 8.9659128334, "An": 9.2683204565, "Lc": 39.5085751937,
             "Ne": 8.9056618615, "Di-Mg": 16.4299656919, "Di-Fe": 2.6900989026,
             "Wo": 5.1931966019, "Ap": 1.2573033778},
        )
        for (name, oxides, _), targets in zip(CASES, expected):
            with self.subTest(name=name):
                result = calculate_hutchison(dict(zip(OXIDE_MASS, oxides)))
                for mineral, target in targets.items():
                    self.assertAlmostEqual(result["minerals_wt_percent"][mineral], target, delta=1e-7)
                self.assertIsNone(result["mass_balance_wt_percent"])
                self.assertGreater(result["normative_sum_wt_percent"], 0)
                self.assertTrue(result["warnings"])

    def test_hutchison_rejects_unsupported_components(self):
        sample = dict(zip(OXIDE_MASS, CASES[0][1]))
        with self.assertRaises(ValueError):
            calculate_hutchison({**sample, "F": 100})
        with self.assertRaises(ValueError):
            calculate_hutchison(sample, carbon_mode="calcite")

    def test_hutchison_extreme_silica_deficit_is_not_negative_mineral(self):
        oxides = (37.3778232, .17898399, 20.25502151, .667576103, 2.253496553,
                  .049717775, 22.14429696, 17.03330969, .01988711, .009943555, .009943555)
        result = calculate_hutchison(dict(zip(OXIDE_MASS, oxides)))
        self.assertGreater(result["silica_deficit_wt_percent"], 6.9)
        self.assertEqual(result["minerals_wt_percent"]["Lc"], 0)
        self.assertTrue(all(value >= 0 for value in result["minerals_wt_percent"].values()))

    def test_idaho_granite_published_worked_norm(self):
        sample = {"SiO2": 70.66, "TiO2": .24, "Al2O3": 15.99, "Fe2O3": .76,
                  "FeO": .70, "MnO": .03, "MgO": .47, "CaO": 1.81,
                  "Na2O": 4.76, "K2O": 3.55, "P2O5": .07}
        expected = {"Qz": 24.86, "C": 1.19, "Or": 20.99, "Ab": 40.28,
                    "An": 8.51, "Hy": 1.48, "Mt": 1.09, "Il": .46, "Ap": .16}
        result = calculate_cipw(sample)
        minerals = result["minerals_wt_percent"]
        self.assertAlmostEqual(result["oxide_total_after_iron"], 99.04)
        for name, published in expected.items():
            actual = (minerals["Hy-Fe"] + minerals["Hy-Mg"] if name == "Hy" else minerals[name])
            with self.subTest(mineral=name):
                self.assertAlmostEqual(actual * 99.04 / 100, published, delta=.015)
        self.assertEqual(minerals["Ne"], 0)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_pure_mineral_stoichiometric_limiting_cases(self):
        cases = {"Qz": {"SiO2": 1}, "C": {"Al2O3": 1},
                 "Or": {"K2O": 1, "Al2O3": 1, "SiO2": 6},
                 "Ab": {"Na2O": 1, "Al2O3": 1, "SiO2": 6},
                 "An": {"CaO": 1, "Al2O3": 1, "SiO2": 2},
                 "Ne": {"Na2O": 1, "Al2O3": 1, "SiO2": 2},
                 "Lc": {"K2O": 1, "Al2O3": 1, "SiO2": 4},
                 "Kp": {"K2O": 1, "Al2O3": 1, "SiO2": 2},
                 "Ac": {"Na2O": 1, "Fe2O3": 1, "SiO2": 4},
                 "Ru": {"TiO2": 1}, "Il": {"FeO": 1, "TiO2": 1},
                 "Mt": {"FeO": 1, "Fe2O3": 1}, "Hm": {"Fe2O3": 1},
                 "Ap": {"CaO": 10 / 3, "P2O5": 1},
                 "Wo": {"CaO": 1, "SiO2": 1}, "Cs": {"CaO": 2, "SiO2": 1},
                 "Di-Mg": {"CaO": 1, "MgO": 1, "SiO2": 2},
                 "Hy-Mg": {"MgO": 1, "SiO2": 1}, "Ol-Mg": {"MgO": 2, "SiO2": 1}}
        for mineral, moles in cases.items():
            mass = {oxide: count * OXIDE_MASS[oxide] for oxide, count in moles.items()}
            total = sum(mass.values())
            sample = {oxide: 100 * mass.get(oxide, 0) / total for oxide in OXIDE_MASS}
            with self.subTest(mineral=mineral):
                result = calculate_cipw(sample)
                self.assertAlmostEqual(result["minerals_wt_percent"][mineral], 100, places=9)
                self.assertAlmostEqual(result["mass_balance_wt_percent"], 100, places=9)

    def test_usgs_g1_granite_quartz_historical_comparison(self):
        sample = {"SiO2": 72.19, "Al2O3": 14.12, "Fe2O3": .97, "FeO": 1.04,
                  "MgO": .48, "MnO": .03, "CaO": 1.43, "Na2O": 3.27,
                  "K2O": 5.30, "TiO2": .25, "P2O5": .08}
        result = calculate_cipw(sample)
        minerals = result["minerals_wt_percent"]
        original_basis = result["oxide_total_after_iron"] / 100
        self.assertAlmostEqual(result["oxide_total_after_iron"], 99.16)
        self.assertAlmostEqual(minerals["Qz"] * original_basis, 29.28, delta=.35)
        self.assertAlmostEqual(minerals["Or"] * original_basis, 31.14, delta=.20)
        self.assertAlmostEqual(minerals["Ab"] * original_basis, 27.77, delta=.12)
        self.assertEqual(minerals["Ne"], 0)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_winter_2014_orendite_published_norm(self):
        sample = {"SiO2": 35.6, "TiO2": 5.98, "Al2O3": 12.9, "Fe2O3": 7.68,
                  "FeO": 9.28, "MnO": .05, "MgO": 5.40, "CaO": 8.46,
                  "Na2O": 8.35, "K2O": 2.78, "P2O5": 2.13}
        expected = {"Ap": 4.93, "Il": 11.36, "Ac": 17.42, "Mt": 2.40,
                    "Ne": 27.56, "Cs": 8.69, "Ol": 13.97, "Lc": 10.67, "Kp": 1.60}
        result = calculate_cipw(sample)
        minerals = result["minerals_wt_percent"]
        self.assertAlmostEqual(result["oxide_total_after_iron"], 98.61)
        for name, published in expected.items():
            actual = (minerals["Ol-Fe"] + minerals["Ol-Mg"] if name == "Ol" else minerals[name])
            with self.subTest(mineral=name):
                self.assertAlmostEqual(actual * 98.61 / 100, published, delta=.01)
        self.assertEqual(minerals["Qz"], 0)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_pruseth_2009_published_sinclas_ultrabasic_norm(self):
        sample = {"SiO2": 44.906, "TiO2": 2.709, "Al2O3": 14.945, "Fe2O3": 1.927,
                  "FeO": 12.850, "MnO": .215, "MgO": 9.057, "CaO": 10.887,
                  "Na2O": 1.840, "K2O": .307, "P2O5": .358}
        expected = {"Or": 1.814, "Ab": 15.569, "An": 31.612, "Di": 16.471,
                    "Hy": 7.629, "Ol": 18.135, "Mt": 2.794, "Il": 5.145, "Ap": .829}
        result = calculate_cipw(sample)
        minerals = result["minerals_wt_percent"]
        for name, published in expected.items():
            actual = (minerals[name + "-Fe"] + minerals[name + "-Mg"]
                      if name in ("Di", "Hy", "Ol") else minerals[name])
            with self.subTest(mineral=name):
                self.assertAlmostEqual(actual, published, delta=.00065)
        self.assertAlmostEqual(result["oxide_total_after_iron"], 100.001)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_reference_major_oxide_examples(self):
        for name, oxides, expected in CASES:
            with self.subTest(name=name):
                result = calculate_cipw(dict(zip(OXIDE_MASS, oxides)))
                self.assertAlmostEqual(result["mass_balance_wt_percent"], 100, places=8)
                for mineral, target in expected.items():
                    self.assertAlmostEqual(result["minerals_wt_percent"][mineral], target, delta=.001)

    def test_reference_calcium_deficient_phosphate_cases(self):
        cases = (
            ((73.03109974, .169816536, 15.14363934, .977435499, .778703757, .059935248, .339633072, .59935248, 2.996762402, 5.154431331, .7491906), .294061789),
            ((74.05550989, .099899514, 15.0748367, 1.002937187, .795840334, .039959806, .13985932, .299698543, 3.046935184, 4.955015905, .48950762), .261926278),
            ((73.22567956, .30951678, 14.53730426, 1.456140716, 1.115964384, .069890886, .249610307, .229641482, 3.165058689, 5.3716138, .269579131), .095196847),
        )
        for oxides, reference_free_phosphate in cases:
            with self.subTest(oxides=oxides):
                result = calculate_cipw(dict(zip(OXIDE_MASS, oxides)))
                self.assertAlmostEqual(result["free_p2o5_wt_percent"], reference_free_phosphate, delta=1e-7)
                self.assertGreater(result["minerals_wt_percent"]["Ap"], 0)
                self.assertEqual(result["minerals_wt_percent"]["An"], 0)
                self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)
                self.assertTrue(result["warnings"])

    def test_kelsey_1965_bostonite_approximate_comparison(self):
        sample = {"SiO2": 61.15, "Al2O3": 22.07, "Fe2O3": 1.05, "FeO": 1.02,
                  "MgO": .40, "CaO": .75, "Na2O": 5.86, "K2O": 7.01,
                  "TiO2": .21, "MnO": 0, "P2O5": 0}
        result = calculate_cipw(sample)
        for mineral, expected in {"C": 3.47, "Or": 41.14, "Ab": 45.59, "An": 3.89,
                                  "Ne": 2.27, "Mt": 1.39, "Il": .46}.items():
            self.assertAlmostEqual(result["minerals_wt_percent"][mineral], expected, delta=.55)

    def test_measured_zero_iron_is_preserved(self):
        sample = dict(zip(OXIDE_MASS, CASES[0][1]))
        sample["Fe2O3"] = 0
        result = calculate_cipw(sample)
        self.assertEqual(result["adjusted_wt_percent"]["Fe2O3"], 0)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_explicit_iron_fraction_conserves_iron(self):
        sample = dict(zip(OXIDE_MASS, CASES[0][1]))
        sample.pop("FeO")
        sample.pop("Fe2O3")
        sample["FeOT"] = 10
        result = calculate_cipw(sample, "total_feo", .25)
        adjusted = result["adjusted_wt_percent"]
        ferric = 2 * adjusted["Fe2O3"] / OXIDE_MASS["Fe2O3"]
        ferrous = adjusted["FeO"] / OXIDE_MASS["FeO"]
        self.assertAlmostEqual(ferric / (ferric + ferrous), .25)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)
        with self.assertRaises(ValueError):
            calculate_cipw(sample, "total_feo")

    def test_iron_representations_agree_for_same_atomic_fraction(self):
        measured = dict(zip(OXIDE_MASS, CASES[0][1]))
        ferrous_atoms = measured["FeO"] / OXIDE_MASS["FeO"]
        ferric_atoms = 2 * measured["Fe2O3"] / OXIDE_MASS["Fe2O3"]
        total_atoms = ferrous_atoms + ferric_atoms
        fraction = ferric_atoms / total_atoms
        base = {key: value for key, value in measured.items() if key not in ("FeO", "Fe2O3")}
        results = [calculate_cipw(measured),
                   calculate_cipw({**base, "FeOT": total_atoms * OXIDE_MASS["FeO"]}, "total_feo", fraction),
                   calculate_cipw({**base, "Fe2O3T": total_atoms * OXIDE_MASS["Fe2O3"] / 2}, "total_fe2o3", fraction)]
        for result in results[1:]:
            for name, expected in results[0]["minerals_wt_percent"].items():
                with self.subTest(mineral=name, iron=result["iron_method"]):
                    self.assertAlmostEqual(result["minerals_wt_percent"][name], expected, places=10)

    def test_missing_invalid_and_unhandled_inputs_fail(self):
        sample = dict(zip(OXIDE_MASS, CASES[0][1]))
        for changes in ({"P2O5": None}, {"SiO2": -1}, {"MgO": float("nan")}, {"F": None}, {"BaO": 1}, {"FeOT": 3}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                calculate_cipw({**sample, **changes})

    def test_minor_components_mass_balance_and_units(self):
        sample = dict(zip(OXIDE_MASS, CASES[0][1]))
        sample.update(CO2=1.2, SO3=.4, F=800, Cl=350, S=400, Ni=50, Co=30,
                      Sr=500, Ba=400, Rb=100, Cs=5, Li=20, Zr=300, Cr=200, V=150)
        for carbon_mode in ("free", "calcite", "cancrinite"):
            with self.subTest(carbon_mode=carbon_mode):
                result = calculate_cipw(sample, carbon_mode=carbon_mode)
                self.assertAlmostEqual(sum(result["adjusted_wt_percent"].values()), 100)
                self.assertAlmostEqual(result["mass_balance_wt_percent"], 100, places=8)
                self.assertGreater(result["minerals_wt_percent"]["Zrn"], 0)
                self.assertGreater(result["minerals_wt_percent"]["Chr"], 0)
                self.assertGreater(result["minerals_wt_percent"]["Py"], 0)
                self.assertGreater(result["free_oxygen_wt_percent"], 0)
                self.assertEqual(result["carbon_mode"], carbon_mode)
                self.assertGreater(result["free_components_wt_percent"]["CO2"] if carbon_mode == "free"
                                   else result["minerals_wt_percent"]["Cal" if carbon_mode == "calcite" else "Nc"], 0)

    def test_minor_component_limiting_cases(self):
        sample = dict.fromkeys(OXIDE_MASS, 0)
        sample.update(SiO2=90, P2O5=5, CaO=5, F=100000, Cl=100000, S=100000,
                      SO3=5, CO2=5, Cr=100000)
        result = calculate_cipw(sample, carbon_mode="calcite")
        for name in ("F", "Cl", "S", "SO3", "CO2", "Cr2O3_V2O3"):
            with self.subTest(component=name):
                self.assertGreater(result["free_components_wt_percent"][name], 0)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100, places=8)
        self.assertTrue(result["warnings"])

    def test_fluorapatite_uses_f_before_fluorite(self):
        sample = dict.fromkeys(OXIDE_MASS, 0)
        sample.update(SiO2=60, CaO=30, P2O5=10, F=100)
        result = calculate_cipw(sample)
        self.assertGreater(result["minerals_wt_percent"]["Ap"], 0)
        self.assertEqual(result["minerals_wt_percent"]["Fl"], 0)
        self.assertAlmostEqual(result["free_oxygen_wt_percent"], result["adjusted_wt_percent"]["F"] / 18.9984032 * 15.9994 / 2)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_minor_phase_stoichiometry(self):
        base = dict(zip(OXIDE_MASS, CASES[0][1]))
        cases = (
            ("Cl", 100, "Hl", lambda adjusted: adjusted["Cl"] / 35.4527 * ((61.97894 - 15.9994) / 2 + 35.4527)),
            ("SO3", .1, "Th", lambda adjusted: adjusted["SO3"] / 80.0642 * (61.97894 + 80.0642)),
            ("S", 100, "Py", lambda adjusted: adjusted["S"] / (2 * 32.066) *
             ((adjusted["FeO"] + adjusted["MnO"]) / (adjusted["FeO"] / 71.8444 + adjusted["MnO"] / 70.937449) - 15.9994 + 2 * 32.066)),
            ("Zr", 100, "Zrn", lambda adjusted: adjusted["ZrO2"] / 123.2228 * (123.2228 + 60.0843)),
        )
        for element, value, mineral, expected in cases:
            with self.subTest(element=element):
                result = calculate_cipw({**base, element: value})
                self.assertAlmostEqual(result["minerals_wt_percent"][mineral], expected(result["adjusted_wt_percent"]), places=10)
                self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_reference_trace_components_in_non_calcium_minerals(self):
        sample = {"SiO2": 59.42141068, "TiO2": .472860522, "Al2O3": 14.85535267,
                  "Fe2O3": 1.615641952, "FeO": 1.662054129, "MnO": .105661311,
                  "MgO": 3.63014604, "CaO": 8.03444426, "Na2O": 1.611073458,
                  "K2O": 7.155676919, "P2O5": .410091426, "Ni": 51, "Sr": 3535,
                  "Ba": 4940, "Rb": 243, "Zr": 80, "Cr": 65, "V": 90}
        result = calculate_cipw(sample)
        for mineral, expected in {"Or": 42.37874163, "Ab": 13.6323896,
                                  "Zrn": .015910473, "Chr": .033226169}.items():
            with self.subTest(mineral=mineral):
                self.assertAlmostEqual(result["minerals_wt_percent"][mineral], expected, delta=1e-6)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_free_phosphate_and_silica_deficiency_are_accounted(self):
        sample = dict(zip(OXIDE_MASS, CASES[0][1]))
        for changes, key in (({"CaO": 0, "P2O5": 5}, "free_p2o5_wt_percent"),
                             ({"SiO2": 1}, "silica_deficit_wt_percent")):
            with self.subTest(changes=changes):
                result = calculate_cipw({**sample, **changes})
                self.assertGreater(result[key], 0)
                self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)
                self.assertTrue(result["warnings"])

    def test_kaliophilite_contributes_to_di_and_deficit_is_reported(self):
        sample = dict.fromkeys(OXIDE_MASS, 0)
        sample.update(SiO2=20, Al2O3=20, K2O=40)
        result = calculate_cipw(sample)
        self.assertGreater(result["minerals_wt_percent"]["Kp"], 0)
        self.assertAlmostEqual(result["di"], result["minerals_wt_percent"]["Kp"])
        self.assertGreater(result["silica_deficit_wt_percent"], 0)
        self.assertAlmostEqual(result["mass_balance_wt_percent"], 100)

    def test_batch_api_returns_per_sample_errors(self):
        from fastapi import HTTPException
        from main import calculate_cipw_batch

        sample = dict(zip(OXIDE_MASS, CASES[0][1]))
        async def inline_worker(function):
            return function()
        with patch("api.calculations.run_in_threadpool", inline_worker):
            result = asyncio.run(calculate_cipw_batch({"unit": "wt.%", "samples": [sample, {**sample, "MgO": None}]}))
            minor_result = asyncio.run(calculate_cipw_batch({"unit": "wt.%", "samples": [{**sample, "CO2": 0, "F": 200}]}))
            hutchison = asyncio.run(calculate_cipw_batch({"unit": "wt.%", "method": "hutchison", "samples": [sample]}))
        self.assertIsNotNone(result["results"][0]["result"])
        self.assertIn("Missing MgO", result["results"][1]["error"])
        self.assertIn("major oxides only", minor_result["results"][0]["error"])
        self.assertIn("Hutchison", hutchison["results"][0]["result"]["method"])
        with self.assertRaises(HTTPException):
            asyncio.run(calculate_cipw_batch({"samples": [sample]}))
        with self.assertRaises(HTTPException):
            asyncio.run(calculate_cipw_batch({"unit": "wt.%", "carbon_mode": "calcite", "samples": [sample]}))

    def test_batch_api_accepts_per_sample_ferric_fractions(self):
        from fastapi import HTTPException
        from main import calculate_cipw_batch

        sample = dict(zip(OXIDE_MASS, CASES[0][1]))
        sample["FeOT"] = sample.pop("FeO") + sample.pop("Fe2O3") * 2 * OXIDE_MASS["FeO"] / OXIDE_MASS["Fe2O3"]
        async def inline_worker(function):
            return function()
        payload = {"unit": "wt.%", "iron_mode": "total_feo", "samples": [sample, sample, sample], "ferric_fractions": [0.1, 0.4, None]}
        with patch("api.calculations.run_in_threadpool", inline_worker):
            result = asyncio.run(calculate_cipw_batch(payload))["results"]
            with self.assertRaises(HTTPException):
                asyncio.run(calculate_cipw_batch({**payload, "ferric_fractions": [0.1]}))
        self.assertNotEqual(result[0]["result"]["minerals_wt_percent"]["Mt"], result[1]["result"]["minerals_wt_percent"]["Mt"])
        self.assertIn("Ferric fraction", result[2]["error"])


if __name__ == "__main__":
    unittest.main()
