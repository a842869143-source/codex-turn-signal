"""Read one of the twelve five-minute slices ending at a finder snapshot."""

from .desktop import recent_many

PAGE_SECONDS = 300
PAGE_COUNT = 12


def history_page(home, threads, *, now, anchor, page=0):
    """Return the right edge and v1 traces for the catalog's current threads.

    Page zero is a fresh capture, including its final second. Older pages
    exclude their right edge so adjacent pages never count a send twice.
    The client retains page zero. Only its clock travels back to the reader.
    """
    if (type(page) is not int or not 0 <= page < PAGE_COUNT
            or type(anchor) is not int or not 0 <= anchor <= now
            or now - anchor > PAGE_SECONDS or (page == 0 and anchor != now)):
        raise ValueError("Invalid or expired history window")
    end = anchor - page * PAGE_SECONDS
    return end, recent_many(home, threads, now=end, historical=page > 0)
