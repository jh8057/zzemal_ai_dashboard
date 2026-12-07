from enum import IntEnum


class Level(IntEnum):
    """숫자가 낮을수록 더 엄격해요. 충돌하면 min()으로 더 엄격한 쪽을 골라요."""

    PRIVATE = 0
    SUMMARY = 1
    PUBLIC = 2

    @classmethod
    def parse(cls, value: str) -> "Level":
        return cls[value.strip().upper()]

    @property
    def label(self) -> str:
        return self.name.lower()
