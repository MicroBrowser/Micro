import os
import subprocess
import sys
import time
import unittest


@unittest.skipUnless(sys.platform == "win32", "Windows job accounting")
class WindowsSamplerTest(unittest.TestCase):
    def test_tree_accounting_and_cleanup(self):
        import windows_sampler
        child = "import time; time.sleep(20)"
        parent = f"import subprocess,sys,time; subprocess.Popen([sys.executable,'-c',{child!r}]); time.sleep(20)"
        run = windows_sampler.WindowsRun([sys.executable, "-c", parent], os.environ.copy())
        try:
            for _ in range(50):
                ticks, rss = run.stats()
                if ticks and rss:
                    break
                time.sleep(.1)
            self.assertGreater(ticks, 0)
            self.assertGreater(rss, 0)
            self.assertIsNone(run.poll())
            self.assertGreater(windows_sampler.ram_mb(), 0)
        finally:
            run.close()


if __name__ == "__main__":
    unittest.main()
