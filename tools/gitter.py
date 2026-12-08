"""Kleines Ortsraster für die Weltwerkzeuge (0.37.0): Suchen nach Häusern, Bäumen, Straßen und Plätzen in der Nähe, ohne die ganze Karte zu durchlaufen."""
import math

class Gitter:
    def __init__(self, zelle=16.0):
        self.z = zelle; self.m = {}
    def setze(self, x0, z0, x1, z1, wert):
        Z = self.z
        for i in range(int(math.floor(x0 / Z)), int(math.floor(x1 / Z)) + 1):
            for j in range(int(math.floor(z0 / Z)), int(math.floor(z1 / Z)) + 1):
                self.m.setdefault((i, j), []).append(wert)
    def punkt(self, x, z, wert): self.setze(x, z, x, z, wert)
    def bereich(self, x0, z0, x1, z1):
        """alle Werte in den Zellen, die das Rechteck berühren (ohne doppelte, Reihenfolge der Einfügung nicht garantiert)"""
        Z = self.z; aus = {}
        for i in range(int(math.floor(x0 / Z)), int(math.floor(x1 / Z)) + 1):
            for j in range(int(math.floor(z0 / Z)), int(math.floor(z1 / Z)) + 1):
                for w in self.m.get((i, j), ()): aus[id(w) if not isinstance(w, int) else w] = w
        return list(aus.values())
    def bei(self, x, z): return self.m.get((int(math.floor(x / self.z)), int(math.floor(z / self.z))), ())
