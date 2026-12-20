import unittest

from run import spread


class Repeatability(unittest.TestCase):
    def test_outlier_remains_in_range(self):
        self.assertEqual(spread([10, 12, 13, 11, 900]), {"min": 10, "max": 900, "mad": 1})

    def test_one_run(self):
        self.assertEqual(spread([3])["mad"], 0)


if __name__ == "__main__":
    unittest.main()
