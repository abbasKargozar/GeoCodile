import asyncio
import unittest

from modules.CIPW import OXIDE_MASS
from modules.Hutchison_1975 import calculate_hutchison_1975


def sample(**values):
    return {name: values.get(name, 0) for name in OXIDE_MASS}


class Hutchison1975Tests(unittest.TestCase):
    def test_pure_quartz_and_binary_conversion(self):
        result = calculate_hutchison_1975(sample(SiO2=60.08, Al2O3=10.196, Na2O=6.198))
        weight = result['minerals_wt_percent']
        volume = result['minerals_volume_percent']
        catanorm = result['minerals_catanorm_percent']
        for values in (weight, volume, catanorm):
            self.assertAlmostEqual(sum(values.values()), 100)
        self.assertAlmostEqual(volume['Qz'] / volume['Ab'],
                               weight['Qz'] / weight['Ab'] * 1.019 / 1.031)
        self.assertAlmostEqual(catanorm['Qz'] / catanorm['Ab'],
                               weight['Qz'] / weight['Ab'] * .942 / 1.079)
        quartz = calculate_hutchison_1975(sample(SiO2=100))
        self.assertAlmostEqual(quartz['minerals_volume_percent']['Qz'], 100)

    def test_spinel_and_ferric_conversion(self):
        result = calculate_hutchison_1975(sample(SiO2=41.9417295, TiO2=5.488005223,
            Al2O3=26.41574223, Fe2O3=5.396162538, FeO=13.96574108, MnO=.280330326,
            MgO=2.199514863, CaO=1.509470985, Na2O=1.035065818, K2O=1.186012916,
            P2O5=.582224523))
        self.assertGreater(result['minerals_wt_percent']['Sp-Mg'], 0)
        self.assertGreater(result['minerals_wt_percent']['Sp-Fe'], 0)
        self.assertAlmostEqual(sum(result['minerals_catanorm_percent'].values()), 100)

    def test_unclosed_silica_is_not_reported(self):
        oxides = (37.3778232, .17898399, 20.25502151, .667576103, 2.253496553,
                  .049717775, 22.14429696, 17.03330969, .01988711, .009943555, .009943555)
        with self.assertRaisesRegex(ValueError, 'residual_silica_deficit'):
            calculate_hutchison_1975(dict(zip(OXIDE_MASS, oxides)))

    def test_di_uses_standard_felsic_minerals(self):
        result = calculate_hutchison_1975(sample(SiO2=60, Al2O3=40))
        self.assertGreater(result['minerals_wt_percent']['C'], 0)
        self.assertAlmostEqual(result['di'], result['minerals_wt_percent']['Qz'])
        self.assertGreater(result['hutchison_salic_minus_an'], result['di'])

    def test_calcium_deficient_phosphate_is_reported(self):
        oxides = sample(SiO2=73.03109974, TiO2=.169816536, Al2O3=15.14363934,
                        Fe2O3=.977435499, FeO=.778703757, MnO=.059935248,
                        MgO=.339633072, CaO=.59935248, Na2O=2.996762402,
                        K2O=5.154431331, P2O5=.7491906)
        result = calculate_hutchison_1975(oxides)
        self.assertGreater(result['minerals_wt_percent']['Ap'], 0)
        self.assertEqual(result['minerals_wt_percent']['An'], 0)
        self.assertAlmostEqual(result['free_p2o5_wt_percent'], .294061789, delta=.001)

    def test_api_returns_separate_bases(self):
        from main import calculate_cipw_batch
        response = asyncio.run(calculate_cipw_batch({'unit': 'wt.%', 'method': 'hutchison_1975',
                                                     'samples': [sample(SiO2=100)]}))
        result = response['results'][0]['result']
        self.assertIsNotNone(result)
        self.assertAlmostEqual(result['minerals_wt_percent']['Qz'], 100)
        self.assertAlmostEqual(result['minerals_volume_percent']['Qz'], 100)

    def test_published_idaho_granite_example(self):
        oxides = sample(SiO2=70.66, TiO2=.24, Al2O3=15.99, Fe2O3=.76, FeO=.70,
                        MnO=.03, MgO=.47, CaO=1.81, Na2O=4.76, K2O=3.55, P2O5=.07)
        targets = {'Qz': 24.86, 'C': 1.19, 'Or': 20.99, 'Ab': 40.28, 'An': 8.51,
                   'Hy': 1.48, 'Mt': 1.09, 'Il': .46, 'Ap': .16}
        minerals = calculate_hutchison_1975(oxides)['minerals_wt_percent']
        for name, target in targets.items():
            value = (minerals['Hy-Mg'] + minerals['Hy-Fe'] if name == 'Hy' else minerals[name])
            with self.subTest(mineral=name):
                self.assertAlmostEqual(value * .9904, target, delta=.03)

    def test_published_ultrabasic_example(self):
        oxides = sample(SiO2=44.906, TiO2=2.709, Al2O3=14.945, Fe2O3=1.927,
                        FeO=12.850, MnO=.215, MgO=9.057, CaO=10.887,
                        Na2O=1.840, K2O=.307, P2O5=.358)
        targets = {'Or': 1.814, 'Ab': 15.569, 'An': 31.612, 'Di': 16.471,
                   'Hy': 7.629, 'Ol': 18.135, 'Mt': 2.794, 'Il': 5.145, 'Ap': .829}
        minerals = calculate_hutchison_1975(oxides)['minerals_wt_percent']
        for name, target in targets.items():
            value = (minerals[name + '-Mg'] + minerals[name + '-Fe']
                     if name in ('Di', 'Hy', 'Ol') else minerals[name])
            with self.subTest(mineral=name):
                self.assertAlmostEqual(value, target, delta=.03)


if __name__ == '__main__':
    unittest.main()
