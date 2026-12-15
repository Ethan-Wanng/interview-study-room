import re

def mask_pii(text: str) -> tuple[str, bool]:
    masked, count = re.subn(r"(1[3-9]\d)\d{4}(\d{4})", r"\1****\2", text)
    return masked, count > 0
