#!/usr/bin/env python3
# Code map: print method-level structure of a Python file with line ranges.
#
# WHY this exists: Large files cause LLM agents to hit context compaction
# when Read loads the entire file. This tool shows the structure so agents
# can Read with offset/limit to load only the function they need —
# typically 86% context reduction.

import ast
import sys
import tokenize
import io
from pathlib import Path


def count_comments_in_range(source, start, end):
    # Count # comment lines within a line range
    count = 0
    try:
        tokens = list(tokenize.generate_tokens(io.StringIO(source).readline))
        for tok_type, _, tok_start, _, _ in tokens:
            if tok_type == tokenize.COMMENT and start <= tok_start[0] <= end:
                count += 1
    except tokenize.TokenError:
        pass
    return count


def build_map(source):
    # Parse file and build hierarchical structure of classes/functions/methods
    # WHY walk manually instead of ast.walk: ast.walk doesn't preserve
    # parent-child relationships — we need to show methods INSIDE classes,
    # not as flat top-level entries
    try:
        tree = ast.parse(source)
    except SyntaxError as e:
        return [{'error': str(e)}]

    entries = []

    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            end = getattr(node, 'end_lineno', node.lineno)
            entries.append({
                'name': node.name,
                'kind': 'async def' if isinstance(node, ast.AsyncFunctionDef) else 'def',
                'start': node.lineno,
                'end': end,
                'size': end - node.lineno + 1,
                'children': [],
            })

        elif isinstance(node, ast.ClassDef):
            end = getattr(node, 'end_lineno', node.lineno)
            children = []
            for child in node.body:
                if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    child_end = getattr(child, 'end_lineno', child.lineno)
                    children.append({
                        'name': child.name,
                        'kind': 'async def' if isinstance(child, ast.AsyncFunctionDef) else 'def',
                        'start': child.lineno,
                        'end': child_end,
                        'size': child_end - child.lineno + 1,
                    })
            entries.append({
                'name': node.name,
                'kind': 'class',
                'start': node.lineno,
                'end': end,
                'size': end - node.lineno + 1,
                'children': children,
            })

    return entries


def print_map(filepath, function_filter=None):
    source = Path(filepath).read_text(encoding='utf-8')
    total_lines = len(source.split('\n'))
    total_comments = count_comments_in_range(source, 1, total_lines)

    entries = build_map(source)

    if not entries:
        print(f"{filepath} ({total_lines} lines) — no classes or functions found")
        return

    if function_filter:
        for entry in entries:
            if entry['name'] == function_filter:
                print(f"{filepath}:{entry['name']} L:{entry['start']}-{entry['end']} ({entry['size']} lines)")
                return
            for child in entry.get('children', []):
                if child['name'] == function_filter:
                    print(f"{filepath}:{entry['name']}.{child['name']} L:{child['start']}-{child['end']} ({child['size']} lines)")
                    return
        print(f"Function '{function_filter}' not found in {filepath}")
        return

    print(f"{filepath} ({total_lines} lines, {total_comments} comments)")
    print()

    for entry in entries:
        if 'error' in entry:
            print(f"  SyntaxError: {entry['error']}")
            continue

        kind = entry['kind']
        name = entry['name']
        size = entry['size']
        print(f"  {kind} {name:<40} L:{entry['start']}-{entry['end']:>5}  ({size} lines)")

        for child in entry.get('children', []):
            print(f"    {child['kind']} {child['name']:<38} L:{child['start']}-{child['end']:>5}  ({child['size']} lines)")


def main():
    if len(sys.argv) < 2:
        print("Usage: code_map.py <file.py> [--function NAME]")
        sys.exit(1)

    filepath = sys.argv[1]
    function_filter = None

    if '--function' in sys.argv:
        idx = sys.argv.index('--function')
        if idx + 1 < len(sys.argv):
            function_filter = sys.argv[idx + 1]

    if not Path(filepath).exists():
        print(f"File not found: {filepath}")
        sys.exit(1)

    print_map(filepath, function_filter)


if __name__ == '__main__':
    main()