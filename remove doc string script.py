# Tight WHY detection: only explicit markers placed intentionally
EXPLICIT_WHY_RE = re.compile(
    r'(^|\s)(WHY\b|WHY NOT\b|BECAUSE\b|NOTE:\s|IMPORTANT:\s|GOTCHA:\s|'
    r'WARNING:\s|HACK:\s|WORKAROUND:\s|CAVEAT:\s|'
    r'SPECIAL NOTE|we tried|we used to|previously\b|originally\b|'
    r'trade-?off)',
    re.IGNORECASE
)

def extract_why_paragraphs(text):
    """Extract WHY paragraphs from docstring text."""
    lines = text.split('\n')
    result = []
    in_why_block = False
    in_args_section = False

    for line in lines:
        stripped = line.strip()

        # Skip Args/Returns sections entirely
        if ARGS_RE.match(stripped):
            in_why_block = False
            in_args_section = True
            continue

        if in_args_section:
            if not stripped:
                continue
            if line.startswith('    ') or line.startswith('\t'):
                continue
            in_args_section = False

        # New WHY line starts a block
        if is_why_line(stripped):
            in_why_block = True
            result.append(stripped)
            continue

        # Continuation of WHY block
        if in_why_block:
            if not stripped:
                in_why_block = False
                continue
            result.append(stripped)
            continue

    return result



    ''' 
    For each file:
Parse with ast to find all docstring locations (line_start, line_end)
Process bottom-to-top (to avoid line number shifts)
Extract WHY paragraphs from each docstring
Replace docstring with # comment versions of the WHY content (or nothing if no WHY)
Add pass if the docstring was the only body statement
Verify the result with ast.parse() before writing '''

# # BEFORE:
# def get_connection(db_name='main_db'):
#     """Get a database connection.

#     WHY fresh connection each time: Long-running processes hold connections
#     for hours. Stale connections silently fail after PostgreSQL restarts.

#     Args:
#         db_name: Database name to connect to
#     """

# # AFTER:
# def get_connection(db_name='main_db'):
#     # WHY fresh connection each time: Long-running processes hold connections
#     # for hours. Stale connections silently fail after PostgreSQL restarts.