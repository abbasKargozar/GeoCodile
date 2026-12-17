"""Reusable calculations for preparing compositional data."""

import math


class CompositionNormalizer:
    @staticmethod
    def to_percent(values):
        try:
            total = math.fsum(values.values())
        except OverflowError:
            return None, None
        if not math.isfinite(total) or total <= 0:
            return None, total
        return {name: value / total * 100 for name, value in values.items()}, total
