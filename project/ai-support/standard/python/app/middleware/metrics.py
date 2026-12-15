_METRICS = {"total_requests": 0, "transfer_human_count": 0}

def record_request(transferred: bool):
    _METRICS["total_requests"] += 1
    if transferred:
        _METRICS["transfer_human_count"] += 1

def snapshot() -> dict:
    return {"status": "healthy", **_METRICS}
