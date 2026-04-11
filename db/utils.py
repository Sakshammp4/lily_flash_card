from datetime import datetime, timezone


def parse_dt(value) -> datetime:
    """Convert a DB timestamp (ISO string or datetime) to a timezone-aware UTC datetime."""
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    dt = datetime.fromisoformat(str(value))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
