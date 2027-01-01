import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('media_dry_run', Path(__file__).with_name('dry-run.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class DryRunGrouping(unittest.TestCase):
    def test_managed_renditions_share_their_original_family(self):
        self.assertEqual(module.group_key('/api/public/product-images/asset/original/master.jpg'), module.group_key('/api/public/product-images/asset/optimized/w400.webp'))
    def test_hero_and_product_families_are_distinct(self):
        self.assertNotEqual(module.group_key('/api/public/product-images/asset/original/master.jpg'), module.group_key('/api/public/hero-images/asset/original/master.jpg'))
    def test_static_derivatives_share_their_delivery_family(self):
        self.assertEqual(module.group_key('/products/cushion/1.jpg'), module.group_key('/products/cushion/1-w700.jpg'))
    def test_unknown_locators_are_not_silently_merged(self):
        self.assertNotEqual(module.group_key('/images/feather-square.jpg'), module.group_key('/images/feather-rectangle.jpg'))

if __name__ == '__main__':
    unittest.main()
