"""Entrada usada pelo PyInstaller e para rodar a partir do código-fonte."""
import sys

from vortex.app import main

if __name__ == "__main__":
    sys.exit(main())
