from abc import ABC, abstractmethod
from typing import List
from models.schema_models import Table


class BaseParser(ABC):
    """Abstract base class for all schema parsers.

    Concrete parsers must implement `parse` and return List[Table].
    Parsers extract raw structure only — relationship inference and
    layout computation belong in separate modules (see lessons.md).
    """

    @abstractmethod
    def parse(self, source: str) -> List[Table]:
        """Parse a source (DDL string, CSV text, DSN) into a list of Tables."""
        ...

    def sanitize(self, source: str) -> str:
        """Strip null bytes and normalize line endings before parsing."""
        return source.replace("\x00", "").replace("\r\n", "\n").strip()
